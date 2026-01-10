import Anthropic from '@anthropic-ai/sdk';
import { AiFeatureType } from '@prisma/client';
import { aiUsageService } from './aiUsageService';

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

// Available models
export const MODELS = {
  SONNET: 'claude-sonnet-4-20250514',
  OPUS: 'claude-opus-4-20250514',
  HAIKU: 'claude-haiku-3-5-20241022',
} as const;

export type ModelId = typeof MODELS[keyof typeof MODELS];

// Default model for each feature type
const DEFAULT_MODELS: Record<AiFeatureType, ModelId> = {
  scoring: MODELS.SONNET,
  classification: MODELS.HAIKU,
  remediation: MODELS.SONNET,
  prediction: MODELS.OPUS,
  evidence_analysis: MODELS.SONNET,
  report_generation: MODELS.SONNET,
};

export interface LLMRequestOptions {
  organizationId: string;
  userId: string;
  feature: AiFeatureType;
  model?: ModelId;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  metadata?: Record<string, unknown>;
}

export interface LLMResponse {
  content: string;
  model: string;
  tokensInput: number;
  tokensOutput: number;
  creditsUsed: number;
  costUsd: number;
  stopReason: string | null;
}

export interface LLMStreamOptions extends LLMRequestOptions {
  onToken?: (token: string) => void;
  onComplete?: (response: LLMResponse) => void;
}

class LLMService {
  /**
   * Send a message to Claude and track usage
   */
  async chat(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    options: LLMRequestOptions
  ): Promise<LLMResponse> {
    const {
      organizationId,
      userId,
      feature,
      model = DEFAULT_MODELS[feature],
      maxTokens = 4096,
      temperature = 0.7,
      systemPrompt,
      metadata = {},
    } = options;

    // Check credits before making the call
    const estimatedCredits = aiUsageService.estimateCredits(
      model,
      this.estimateInputTokens(messages, systemPrompt),
      maxTokens,
      feature
    );

    const creditCheck = await aiUsageService.checkCreditsAvailable(organizationId, estimatedCredits);
    if (!creditCheck.available) {
      throw new LLMError(
        'INSUFFICIENT_CREDITS',
        `Insufficient AI credits. Need ~${estimatedCredits}, have ${creditCheck.currentBalance}`,
        { shortfall: creditCheck.shortfall }
      );
    }

    try {
      const response = await anthropic.messages.create({
        model,
        max_tokens: maxTokens,
        temperature,
        system: systemPrompt,
        messages,
      });

      // Extract token usage
      const tokensInput = response.usage.input_tokens;
      const tokensOutput = response.usage.output_tokens;

      // Track usage
      const usageResult = await aiUsageService.trackUsage({
        organizationId,
        userId,
        feature,
        model,
        tokensInput,
        tokensOutput,
        metadata: {
          ...metadata,
          stopReason: response.stop_reason,
        },
      });

      // Extract text content
      const content = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('\n');

      return {
        content,
        model,
        tokensInput,
        tokensOutput,
        creditsUsed: usageResult.creditsUsed,
        costUsd: usageResult.costUsd,
        stopReason: response.stop_reason,
      };
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        throw new LLMError(
          'API_ERROR',
          `Anthropic API error: ${error.message}`,
          { status: error.status }
        );
      }
      throw error;
    }
  }

  /**
   * Simple completion with a single prompt
   */
  async complete(
    prompt: string,
    options: LLMRequestOptions
  ): Promise<LLMResponse> {
    return this.chat(
      [{ role: 'user', content: prompt }],
      options
    );
  }

  /**
   * Stream a response from Claude
   */
  async stream(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    options: LLMStreamOptions
  ): Promise<LLMResponse> {
    const {
      organizationId,
      userId,
      feature,
      model = DEFAULT_MODELS[feature],
      maxTokens = 4096,
      temperature = 0.7,
      systemPrompt,
      metadata = {},
      onToken,
      onComplete,
    } = options;

    let fullContent = '';
    let tokensInput = 0;
    let tokensOutput = 0;
    let stopReason: string | null = null;

    try {
      const stream = await anthropic.messages.stream({
        model,
        max_tokens: maxTokens,
        temperature,
        system: systemPrompt,
        messages,
      });

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          const token = event.delta.text;
          fullContent += token;
          onToken?.(token);
        }
      }

      // Get final message for accurate token counts
      const finalMessage = await stream.finalMessage();
      tokensInput = finalMessage.usage.input_tokens;
      tokensOutput = finalMessage.usage.output_tokens;
      stopReason = finalMessage.stop_reason;

      // Track usage
      const usageResult = await aiUsageService.trackUsage({
        organizationId,
        userId,
        feature,
        model,
        tokensInput,
        tokensOutput,
        metadata: {
          ...metadata,
          stopReason,
          streamed: true,
        },
      });

      const response: LLMResponse = {
        content: fullContent,
        model,
        tokensInput,
        tokensOutput,
        creditsUsed: usageResult.creditsUsed,
        costUsd: usageResult.costUsd,
        stopReason,
      };

      onComplete?.(response);
      return response;
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        throw new LLMError(
          'API_ERROR',
          `Anthropic API error: ${error.message}`,
          { status: error.status }
        );
      }
      throw error;
    }
  }

  /**
   * Analyze evidence/documents
   */
  async analyzeEvidence(
    content: string,
    context: string,
    options: Omit<LLMRequestOptions, 'feature'>
  ): Promise<LLMResponse> {
    const systemPrompt = `You are an AI compliance expert analyzing evidence documents for regulatory audits.
Your task is to analyze the provided evidence and determine its relevance to the compliance context.
Provide a structured analysis including:
1. Summary of the evidence
2. Relevance score (0-100)
3. Key compliance points addressed
4. Any gaps or concerns`;

    return this.chat(
      [
        {
          role: 'user',
          content: `Context: ${context}\n\nEvidence to analyze:\n${content}`,
        },
      ],
      {
        ...options,
        feature: 'evidence_analysis',
        systemPrompt,
      }
    );
  }

  /**
   * Score an audit response
   */
  async scoreResponse(
    question: string,
    response: string,
    framework: string,
    options: Omit<LLMRequestOptions, 'feature'>
  ): Promise<LLMResponse> {
    const systemPrompt = `You are an AI compliance scoring engine for ${framework} audits.
Evaluate the response against the compliance requirement and provide:
1. A compliance score (0-100)
2. Detailed feedback on the response
3. Specific recommendations for improvement
4. References to relevant framework requirements

Return your analysis in JSON format.`;

    return this.chat(
      [
        {
          role: 'user',
          content: `Question: ${question}\n\nResponse: ${response}`,
        },
      ],
      {
        ...options,
        feature: 'scoring',
        systemPrompt,
        temperature: 0.3, // Lower temperature for consistent scoring
      }
    );
  }

  /**
   * Generate remediation recommendations
   */
  async generateRemediation(
    gap: string,
    context: string,
    options: Omit<LLMRequestOptions, 'feature'>
  ): Promise<LLMResponse> {
    const systemPrompt = `You are an AI compliance remediation advisor.
Generate practical, actionable recommendations to address compliance gaps.
Consider:
1. Immediate actions required
2. Long-term process improvements
3. Documentation requirements
4. Implementation timeline suggestions
5. Potential challenges and mitigations`;

    return this.chat(
      [
        {
          role: 'user',
          content: `Compliance Gap: ${gap}\n\nContext: ${context}`,
        },
      ],
      {
        ...options,
        feature: 'remediation',
        systemPrompt,
      }
    );
  }

  /**
   * Classify AI system risk
   */
  async classifyRisk(
    systemDescription: string,
    options: Omit<LLMRequestOptions, 'feature'>
  ): Promise<LLMResponse> {
    const systemPrompt = `You are an AI risk classification expert familiar with EU AI Act, ISO 42001, and other AI governance frameworks.
Analyze the AI system and provide:
1. EU AI Act risk category (Minimal, Limited, High-Risk, Prohibited)
2. Risk factors identified
3. Compliance requirements based on classification
4. Recommended safeguards

Return your analysis in JSON format.`;

    return this.chat(
      [
        {
          role: 'user',
          content: systemDescription,
        },
      ],
      {
        ...options,
        feature: 'classification',
        systemPrompt,
        model: MODELS.HAIKU, // Use faster model for classification
      }
    );
  }

  /**
   * Estimate input tokens for pre-flight credit check
   */
  private estimateInputTokens(
    messages: Array<{ role: string; content: string }>,
    systemPrompt?: string
  ): number {
    // Rough estimation: ~4 characters per token
    let totalChars = systemPrompt?.length || 0;
    for (const msg of messages) {
      totalChars += msg.content.length + 10; // +10 for role overhead
    }
    return Math.ceil(totalChars / 4);
  }

  /**
   * Estimate credits before making a call
   */
  estimateCredits(
    feature: AiFeatureType,
    estimatedInputTokens: number,
    maxOutputTokens: number,
    model?: ModelId
  ): number {
    const selectedModel = model || DEFAULT_MODELS[feature];
    return aiUsageService.estimateCredits(
      selectedModel,
      estimatedInputTokens,
      maxOutputTokens,
      feature
    );
  }

  /**
   * Get available models
   */
  getAvailableModels(): typeof MODELS {
    return MODELS;
  }

  /**
   * Get default model for a feature
   */
  getDefaultModel(feature: AiFeatureType): ModelId {
    return DEFAULT_MODELS[feature];
  }
}

/**
 * Custom error class for LLM errors
 */
export class LLMError extends Error {
  code: string;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'LLMError';
    this.code = code;
    this.details = details;
  }
}

export const llmService = new LLMService();
export default llmService;
