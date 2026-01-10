import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { API_URL } from '../utils/api';

interface Question {
  id: string;
  questionText: string;
  questionType: 'yes_no' | 'multiple_choice' | 'free_text' | 'numeric';
  options: string[] | null;
  isRequired: boolean;
  weight: string;
  helpText: string | null;
  controlCode: string;
  controlTitle: string;
  frameworkName: string;
  frameworkId: string;
  response: {
    id: string;
    responseValue: any;
    aiScore: number | null;
    aiFeedback: string | null;
    skipped: boolean;
  } | null;
  answered: boolean;
  skipped: boolean;
}

interface Audit {
  id: string;
  name: string;
  status: string;
}

export function AuditQuestionnaire() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [audit, setAudit] = useState<Audit | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [answeredQuestions, setAnsweredQuestions] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  // Current question response state
  const [currentResponse, setCurrentResponse] = useState<any>(null);

  // Group questions by framework
  const questionsByFramework = questions.reduce((acc, q) => {
    if (!acc[q.frameworkName]) {
      acc[q.frameworkName] = [];
    }
    acc[q.frameworkName].push(q);
    return acc;
  }, {} as Record<string, Question[]>);

  const frameworkNames = Object.keys(questionsByFramework);

  // Calculate progress percentage
  const progressPercentage = totalQuestions > 0
    ? Math.round(((answeredQuestions) / totalQuestions) * 100)
    : 0;

  // Get current question
  const currentQuestion = questions[currentQuestionIndex];

  // Fetch audit and questions
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // Fetch audit details
      const auditRes = await fetch(`http://localhost:3001/api/audits/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!auditRes.ok) {
        throw new Error('Failed to load audit');
      }

      const auditData = await auditRes.json();
      setAudit(auditData.audit);

      // Fetch questions
      const questionsRes = await fetch(`http://localhost:3001/api/audits/${id}/questions`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!questionsRes.ok) {
        throw new Error('Failed to load questions');
      }

      const questionsData = await questionsRes.json();
      setQuestions(questionsData.questions);
      setTotalQuestions(questionsData.totalQuestions);
      setAnsweredQuestions(questionsData.answeredQuestions);

      // Find first unanswered question
      const firstUnansweredIndex = questionsData.questions.findIndex(
        (q: Question) => !q.answered && !q.skipped
      );
      if (firstUnansweredIndex >= 0) {
        setCurrentQuestionIndex(firstUnansweredIndex);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load questionnaire');
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Initialize current response when question changes
  useEffect(() => {
    if (currentQuestion) {
      if (currentQuestion.response && !currentQuestion.skipped) {
        setCurrentResponse(currentQuestion.response.responseValue);
      } else {
        // Set default values based on question type
        switch (currentQuestion.questionType) {
          case 'yes_no':
            setCurrentResponse({ answer: '' });
            break;
          case 'multiple_choice':
            setCurrentResponse({ answer: '' });
            break;
          case 'free_text':
            setCurrentResponse({ answer: '' });
            break;
          case 'numeric':
            setCurrentResponse({ answer: '' });
            break;
          default:
            setCurrentResponse({ answer: '' });
        }
      }
    }
  }, [currentQuestionIndex, currentQuestion]);

  // Handle response submission
  const handleSubmitResponse = async () => {
    if (!currentQuestion || !currentResponse) return;

    // Validate response
    if (currentQuestion.questionType === 'yes_no' && !currentResponse.answer) {
      setSaveMessage('Please select Yes or No');
      return;
    }
    if (currentQuestion.questionType === 'multiple_choice' && !currentResponse.answer) {
      setSaveMessage('Please select an option');
      return;
    }
    if (currentQuestion.questionType === 'free_text' && !currentResponse.answer?.trim()) {
      setSaveMessage('Please enter a response');
      return;
    }
    if (currentQuestion.questionType === 'numeric' && currentResponse.answer === '') {
      setSaveMessage('Please enter a number');
      return;
    }

    setSaving(true);
    setSaveMessage('');

    try {
      // Format response value based on question type
      let responseValue = currentResponse;
      if (currentQuestion.questionType === 'numeric') {
        responseValue = { answer: Number(currentResponse.answer) };
      }

      const response = await fetch(`http://localhost:3001/api/audits/${id}/responses`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          responseValue,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to save response');
      }

      setSaveMessage('Response saved!');

      // Update local state
      const updatedQuestions = [...questions];
      updatedQuestions[currentQuestionIndex] = {
        ...currentQuestion,
        answered: true,
        skipped: false,
        response: {
          id: '',
          responseValue,
          aiScore: null,
          aiFeedback: null,
          skipped: false,
        },
      };
      setQuestions(updatedQuestions);

      // Update answered count
      if (!currentQuestion.answered && !currentQuestion.skipped) {
        setAnsweredQuestions(prev => prev + 1);
      }

      // Auto-advance to next unanswered question
      setTimeout(() => {
        setSaveMessage('');
        goToNextUnanswered();
      }, 500);
    } catch (err: any) {
      setSaveMessage(err.message || 'Failed to save response');
    } finally {
      setSaving(false);
    }
  };

  // Handle skipping a question
  const handleSkipQuestion = async () => {
    if (!currentQuestion) return;

    setSaving(true);
    setSaveMessage('');

    try {
      const response = await fetch(`http://localhost:3001/api/audits/${id}/skip`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          skipReason: 'Skipped by user',
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to skip question');
      }

      setSaveMessage('Question skipped');

      // Update local state
      const updatedQuestions = [...questions];
      updatedQuestions[currentQuestionIndex] = {
        ...currentQuestion,
        answered: false,
        skipped: true,
        response: null,
      };
      setQuestions(updatedQuestions);

      // Auto-advance to next unanswered question
      setTimeout(() => {
        setSaveMessage('');
        goToNextUnanswered();
      }, 500);
    } catch (err: any) {
      setSaveMessage(err.message || 'Failed to skip question');
    } finally {
      setSaving(false);
    }
  };

  // Navigation helpers
  const goToNextUnanswered = () => {
    // Find next unanswered question after current
    let nextIndex = currentQuestionIndex + 1;
    while (nextIndex < questions.length) {
      if (!questions[nextIndex].answered && !questions[nextIndex].skipped) {
        setCurrentQuestionIndex(nextIndex);
        return;
      }
      nextIndex++;
    }
    // If no unanswered after current, search from beginning
    for (let i = 0; i < currentQuestionIndex; i++) {
      if (!questions[i].answered && !questions[i].skipped) {
        setCurrentQuestionIndex(i);
        return;
      }
    }
    // If all answered, stay at current
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const goToPrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const goToNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  // Handle completing questionnaire
  const handleCompleteQuestionnaire = async () => {
    // Check if all required questions are answered
    const unansweredRequired = questions.filter(q => q.isRequired && !q.answered && !q.skipped);

    if (unansweredRequired.length > 0) {
      setSaveMessage(`Please answer all required questions. ${unansweredRequired.length} remaining.`);
      // Go to first unanswered required question
      const firstUnansweredIndex = questions.findIndex(q => q.isRequired && !q.answered && !q.skipped);
      if (firstUnansweredIndex >= 0) {
        setCurrentQuestionIndex(firstUnansweredIndex);
      }
      return;
    }

    // Navigate to audit detail to start analysis
    navigate(`/audits/${id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading questionnaire...</p>
        </div>
      </div>
    );
  }

  if (error || !audit) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-red-50 border border-red-200 rounded-lg p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-red-700 mb-2">Error</h2>
          <p className="text-red-600">{error || 'Failed to load questionnaire'}</p>
          <Link to={`/audits/${id}`} className="mt-4 inline-block text-primary hover:underline">
            Back to Audit
          </Link>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-yellow-700 mb-2">No Questions Available</h2>
          <p className="text-yellow-600">No frameworks have been selected for this audit, or the selected frameworks don't have any questions.</p>
          <Link to={`/audits/${id}`} className="mt-4 inline-block text-primary hover:underline">
            Back to Audit
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
              <Link to={`/audits/${id}/evidence`} className="text-sm font-medium text-primary hover:text-primary/80 mr-4">
                Upload Evidence
              </Link>
              <Link to={`/audits/${id}`} className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Exit Questionnaire
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-2">
            <Breadcrumb
              items={[
                { label: 'Audits', href: '/audits' },
                { label: audit.name, href: `/audits/${id}` },
                { label: 'Questionnaire' },
              ]}
            />
            <span className="text-sm font-medium text-gray-700">
              {answeredQuestions} of {totalQuestions} answered ({progressPercentage}%)
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-primary h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar - Question Navigator */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sticky top-32">
              <h3 className="font-semibold text-gray-900 mb-4">Questions</h3>

              {frameworkNames.map(frameworkName => (
                <div key={frameworkName} className="mb-4">
                  <h4 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                    {frameworkName}
                  </h4>
                  <div className="flex flex-wrap gap-1">
                    {questionsByFramework[frameworkName].map((q) => {
                      const globalIndex = questions.findIndex(gq => gq.id === q.id);
                      const isCurrentQuestion = globalIndex === currentQuestionIndex;

                      return (
                        <button
                          key={q.id}
                          onClick={() => setCurrentQuestionIndex(globalIndex)}
                          className={`w-8 h-8 rounded text-xs font-medium transition-colors ${
                            isCurrentQuestion
                              ? 'bg-primary text-white ring-2 ring-primary ring-offset-2'
                              : q.answered
                              ? 'bg-green-100 text-green-700 hover:bg-green-200'
                              : q.skipped
                              ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                          title={`Question ${globalIndex + 1}: ${q.answered ? 'Answered' : q.skipped ? 'Skipped' : 'Unanswered'}`}
                        >
                          {globalIndex + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="mt-4 pt-4 border-t border-gray-200 space-y-2">
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-4 h-4 rounded bg-green-100"></div>
                  <span className="text-gray-600">Answered</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-4 h-4 rounded bg-yellow-100"></div>
                  <span className="text-gray-600">Skipped</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-4 h-4 rounded bg-gray-100"></div>
                  <span className="text-gray-600">Unanswered</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Question Area */}
          <div className="lg:col-span-3">
            {currentQuestion && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                {/* Question Header */}
                <div className="mb-6">
                  <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
                    <span className="font-medium text-primary">{currentQuestion.frameworkName}</span>
                    <span>•</span>
                    <span>{currentQuestion.controlCode}: {currentQuestion.controlTitle}</span>
                  </div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm text-gray-500">Question {currentQuestionIndex + 1} of {totalQuestions}</span>
                    {currentQuestion.isRequired && (
                      <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full">Required</span>
                    )}
                  </div>
                </div>

                {/* Question Text */}
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  {currentQuestion.questionText}
                </h2>

                {/* Help Text */}
                {currentQuestion.helpText && (
                  <div className="mb-6 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-start gap-2">
                      <svg className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <p className="text-sm text-blue-700">{currentQuestion.helpText}</p>
                    </div>
                  </div>
                )}

                {/* Answer Input */}
                <div className="mb-6">
                  {/* Yes/No Question */}
                  {currentQuestion.questionType === 'yes_no' && (
                    <div className="flex gap-4">
                      <button
                        type="button"
                        onClick={() => setCurrentResponse({ answer: 'yes' })}
                        className={`flex-1 py-4 px-6 rounded-lg border-2 font-medium transition-colors ${
                          currentResponse?.answer === 'yes'
                            ? 'border-green-500 bg-green-50 text-green-700'
                            : 'border-gray-200 hover:border-gray-300 text-gray-700'
                        }`}
                      >
                        <svg className="w-6 h-6 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentResponse({ answer: 'no' })}
                        className={`flex-1 py-4 px-6 rounded-lg border-2 font-medium transition-colors ${
                          currentResponse?.answer === 'no'
                            ? 'border-red-500 bg-red-50 text-red-700'
                            : 'border-gray-200 hover:border-gray-300 text-gray-700'
                        }`}
                      >
                        <svg className="w-6 h-6 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        No
                      </button>
                    </div>
                  )}

                  {/* Multiple Choice Question */}
                  {currentQuestion.questionType === 'multiple_choice' && currentQuestion.options && (
                    <div className="space-y-3">
                      {currentQuestion.options.map((option, idx) => (
                        <label
                          key={idx}
                          className={`flex items-center gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                            currentResponse?.answer === option
                              ? 'border-primary bg-primary/5'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="multiple_choice"
                            value={option}
                            checked={currentResponse?.answer === option}
                            onChange={() => setCurrentResponse({ answer: option })}
                            className="h-4 w-4 text-primary border-gray-300 focus:ring-primary"
                          />
                          <span className="text-gray-900">{option}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {/* Free Text Question */}
                  {currentQuestion.questionType === 'free_text' && (
                    <textarea
                      value={currentResponse?.answer || ''}
                      onChange={(e) => setCurrentResponse({ answer: e.target.value })}
                      placeholder="Enter your response here..."
                      rows={5}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                    />
                  )}

                  {/* Numeric Question */}
                  {currentQuestion.questionType === 'numeric' && (
                    <input
                      type="number"
                      value={currentResponse?.answer || ''}
                      onChange={(e) => setCurrentResponse({ answer: e.target.value })}
                      placeholder="Enter a number"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    />
                  )}
                </div>

                {/* Save Message */}
                {saveMessage && (
                  <div className={`mb-4 p-3 rounded-lg ${
                    saveMessage.includes('saved') || saveMessage.includes('skipped')
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    {saveMessage}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={goToPrevious}
                      disabled={currentQuestionIndex === 0}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                      Previous
                    </button>
                    <button
                      onClick={goToNext}
                      disabled={currentQuestionIndex === questions.length - 1}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      Next
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    {!currentQuestion.isRequired && (
                      <button
                        onClick={handleSkipQuestion}
                        disabled={saving}
                        className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors disabled:opacity-50"
                      >
                        Skip Question
                      </button>
                    )}
                    <button
                      onClick={handleSubmitResponse}
                      disabled={saving}
                      className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {saving ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          Saving...
                        </>
                      ) : (
                        <>
                          Save & Continue
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Complete Button - show when all questions are answered */}
                {answeredQuestions === totalQuestions && (
                  <div className="mt-6 pt-6 border-t border-gray-200">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                      <div className="flex items-center gap-2 text-green-700">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="font-medium">All questions have been answered!</span>
                      </div>
                    </div>
                    <button
                      onClick={handleCompleteQuestionnaire}
                      className="w-full py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium flex items-center justify-center gap-2"
                    >
                      Complete Questionnaire & Return to Audit
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default AuditQuestionnaire;
