import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { API_URL } from '../utils/api';

const categories = [
  'AI Ethics',
  'Data Privacy',
  'Model Governance',
  'Risk Management',
  'Compliance',
  'Security',
  'Transparency',
  'Fairness & Bias',
  'Human Oversight',
  'Documentation',
];

// Policy templates
const policyTemplates = [
  {
    id: 'ai-ethics',
    name: 'AI Ethics Policy',
    category: 'AI Ethics',
    summary: 'Establishes ethical principles and guidelines for AI development and deployment within the organization.',
    content: `<h1>AI Ethics Policy</h1>
<h2>1. Purpose</h2>
<p>This policy establishes the ethical principles and guidelines that govern the development, deployment, and use of artificial intelligence systems within our organization.</p>

<h2>2. Scope</h2>
<p>This policy applies to all employees, contractors, and third parties involved in AI-related activities.</p>

<h2>3. Core Principles</h2>
<ul>
<li><strong>Fairness:</strong> AI systems must be designed and deployed to avoid discrimination and ensure equitable treatment.</li>
<li><strong>Transparency:</strong> AI decision-making processes should be explainable and auditable.</li>
<li><strong>Accountability:</strong> Clear ownership and responsibility for AI systems must be established.</li>
<li><strong>Privacy:</strong> AI systems must respect user privacy and data protection requirements.</li>
<li><strong>Safety:</strong> AI systems must be designed with appropriate safeguards to prevent harm.</li>
</ul>

<h2>4. Implementation</h2>
<p>All AI projects must undergo an ethics review before deployment. Teams must document ethical considerations and mitigation strategies.</p>

<h2>5. Review</h2>
<p>This policy will be reviewed annually and updated as necessary to reflect evolving best practices and regulatory requirements.</p>`
  },
  {
    id: 'data-privacy',
    name: 'AI Data Privacy Policy',
    category: 'Data Privacy',
    summary: 'Defines requirements for handling personal data in AI systems, ensuring compliance with privacy regulations.',
    content: `<h1>AI Data Privacy Policy</h1>
<h2>1. Purpose</h2>
<p>This policy defines the requirements for collecting, processing, and storing personal data used in AI systems.</p>

<h2>2. Data Collection</h2>
<ul>
<li>Only collect data necessary for the AI system's intended purpose</li>
<li>Obtain proper consent where required by law</li>
<li>Document all data sources and their legal basis</li>
</ul>

<h2>3. Data Processing</h2>
<ul>
<li>Implement data minimization principles</li>
<li>Apply appropriate anonymization or pseudonymization techniques</li>
<li>Ensure data accuracy and quality</li>
</ul>

<h2>4. Data Retention</h2>
<p>Personal data used for AI training and inference shall be retained only as long as necessary for the specified purpose.</p>

<h2>5. Data Subject Rights</h2>
<p>Processes must be in place to handle data subject requests including access, rectification, and deletion.</p>

<h2>6. Cross-Border Transfers</h2>
<p>Data transfers outside the jurisdiction must comply with applicable transfer mechanisms and regulations.</p>`
  },
  {
    id: 'model-governance',
    name: 'AI Model Governance Policy',
    category: 'Model Governance',
    summary: 'Establishes governance framework for AI model lifecycle management including development, validation, and monitoring.',
    content: `<h1>AI Model Governance Policy</h1>
<h2>1. Purpose</h2>
<p>This policy establishes the governance framework for managing the entire lifecycle of AI models from development through retirement.</p>

<h2>2. Model Development</h2>
<ul>
<li>All AI models must have documented requirements and specifications</li>
<li>Development must follow approved methodologies and coding standards</li>
<li>Version control must be maintained for all model artifacts</li>
</ul>

<h2>3. Model Validation</h2>
<ul>
<li>Independent validation required before production deployment</li>
<li>Performance metrics must meet predefined thresholds</li>
<li>Bias testing must be conducted and documented</li>
</ul>

<h2>4. Model Deployment</h2>
<ul>
<li>Deployment requires approval from designated model owner</li>
<li>Production environment must meet security requirements</li>
<li>Rollback procedures must be documented and tested</li>
</ul>

<h2>5. Model Monitoring</h2>
<p>All production models must be continuously monitored for performance degradation, data drift, and concept drift.</p>

<h2>6. Model Retirement</h2>
<p>Models must be properly decommissioned following documented procedures, including data archival and stakeholder notification.</p>`
  },
  {
    id: 'risk-management',
    name: 'AI Risk Management Policy',
    category: 'Risk Management',
    summary: 'Defines the framework for identifying, assessing, and mitigating risks associated with AI systems.',
    content: `<h1>AI Risk Management Policy</h1>
<h2>1. Purpose</h2>
<p>This policy establishes the framework for identifying, assessing, mitigating, and monitoring risks associated with AI systems.</p>

<h2>2. Risk Categories</h2>
<ul>
<li><strong>Technical Risks:</strong> Model performance, data quality, system reliability</li>
<li><strong>Ethical Risks:</strong> Bias, fairness, transparency concerns</li>
<li><strong>Regulatory Risks:</strong> Compliance with applicable laws and regulations</li>
<li><strong>Operational Risks:</strong> Business continuity, resource availability</li>
<li><strong>Reputational Risks:</strong> Public perception and stakeholder trust</li>
</ul>

<h2>3. Risk Assessment</h2>
<p>All AI systems must undergo a risk assessment before deployment. Risk levels shall be classified as Low, Medium, High, or Critical.</p>

<h2>4. Risk Mitigation</h2>
<p>Appropriate controls must be implemented based on risk level. High and Critical risks require documented mitigation plans approved by senior leadership.</p>

<h2>5. Risk Monitoring</h2>
<p>Ongoing monitoring of risk indicators with regular reporting to the risk committee.</p>

<h2>6. Incident Response</h2>
<p>Clear procedures must be established for responding to AI-related incidents, including escalation paths and communication protocols.</p>`
  },
];


// Editor toolbar button component
function ToolbarButton({
  onClick,
  isActive,
  disabled,
  children,
  title
}: {
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-2 rounded hover:bg-gray-200 transition-colors ${
        isActive ? 'bg-gray-200 text-primary' : 'text-gray-600'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {children}
    </button>
  );
}

export function PolicyNew() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');

  // Initialize TipTap editor
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
    ],
    content: '<p>Start writing your policy content here...</p>',
    editorProps: {
      attributes: {
        class: 'prose prose-sm max-w-none focus:outline-none min-h-[300px] p-4',
      },
    },
  });

  // Handle template selection
  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = policyTemplates.find(t => t.id === templateId);
    if (template) {
      setTitle(template.name);
      setSummary(template.summary);
      setCategory(template.category);
      if (editor) {
        editor.commands.setContent(template.content);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setError('Title is required');
      return;
    }

    if (!editor || editor.isEmpty) {
      setError('Content is required');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const response = await fetch('http://localhost:3001/api/policies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          summary: summary.trim() || null,
          category: category || null,
          content: editor.getHTML(),
          effectiveDate: effectiveDate || null,
          reviewDate: reviewDate || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create policy');
      }

      navigate(`/policies/${data.policy.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create policy');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-primary">AuditAI</h1>
              <nav className="hidden md:flex items-center gap-6 ml-8">
                <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-gray-900">Dashboard</Link>
                <Link to="/audits" className="text-sm font-medium text-gray-600 hover:text-gray-900">Audits</Link>
                <Link to="/ai-systems" className="text-sm font-medium text-gray-600 hover:text-gray-900">AI Systems</Link>
                <Link to="/policies" className="text-sm font-medium text-gray-900">Policies</Link>
                <Link to="/risks" className="text-sm font-medium text-gray-600 hover:text-gray-900">Risks</Link>
                <Link to="/vendors" className="text-sm font-medium text-gray-600 hover:text-gray-900">Vendors</Link>
                <Link to="/reports" className="text-sm font-medium text-gray-600 hover:text-gray-900">Reports</Link>
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user?.fullName}</span>
              <button onClick={logout} className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <Link to="/policies" className="text-primary hover:text-primary-hover text-sm flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Policies
          </Link>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Create New Policy</h2>
            <p className="mt-1 text-sm text-gray-600">
              Create a new AI governance policy for your organization.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
                {error}
              </div>
            )}

            {/* Template Selection */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <label htmlFor="template" className="block text-sm font-medium text-blue-800 mb-2">
                Start from a Template (Optional)
              </label>
              <select
                id="template"
                value={selectedTemplate}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full px-3 py-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white"
              >
                <option value="">Select a template to get started...</option>
                {policyTemplates.map(template => (
                  <option key={template.id} value={template.id}>{template.name}</option>
                ))}
              </select>
              <p className="mt-2 text-xs text-blue-600">
                Selecting a template will pre-fill the form. You can customize the content after selection.
              </p>
            </div>

            {/* Title */}
            <div>
              <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
                Policy Title *
              </label>
              <input
                type="text"
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                placeholder="e.g., AI Model Risk Assessment Policy"
              />
            </div>

            {/* Summary */}
            <div>
              <label htmlFor="summary" className="block text-sm font-medium text-gray-700 mb-1">
                Summary
              </label>
              <textarea
                id="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                placeholder="Brief description of the policy..."
              />
            </div>

            {/* Category and Dates */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
                  Category
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">Select category...</option>
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="effectiveDate" className="block text-sm font-medium text-gray-700 mb-1">
                  Effective Date
                </label>
                <input
                  type="date"
                  id="effectiveDate"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div>
                <label htmlFor="reviewDate" className="block text-sm font-medium text-gray-700 mb-1">
                  Review Date
                </label>
                <input
                  type="date"
                  id="reviewDate"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>
            </div>

            {/* Rich Text Editor */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Policy Content *
              </label>

              {/* Editor Toolbar */}
              <div className="border border-gray-300 rounded-t-lg bg-gray-50 px-2 py-1 flex flex-wrap gap-1">
                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  isActive={editor?.isActive('bold')}
                  disabled={!editor}
                  title="Bold (Ctrl+B)"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 12h8a4 4 0 100-8H6v8zm0 0h9a4 4 0 110 8H6v-8z" />
                  </svg>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  isActive={editor?.isActive('italic')}
                  disabled={!editor}
                  title="Italic (Ctrl+I)"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleStrike().run()}
                  isActive={editor?.isActive('strike')}
                  disabled={!editor}
                  title="Strikethrough"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6M3 12h18M9 4h6v16H9z" />
                  </svg>
                </ToolbarButton>

                <div className="w-px h-6 bg-gray-300 mx-1 self-center" />

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
                  isActive={editor?.isActive('heading', { level: 1 })}
                  disabled={!editor}
                  title="Heading 1"
                >
                  <span className="font-bold text-sm">H1</span>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                  isActive={editor?.isActive('heading', { level: 2 })}
                  disabled={!editor}
                  title="Heading 2"
                >
                  <span className="font-bold text-sm">H2</span>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
                  isActive={editor?.isActive('heading', { level: 3 })}
                  disabled={!editor}
                  title="Heading 3"
                >
                  <span className="font-bold text-sm">H3</span>
                </ToolbarButton>

                <div className="w-px h-6 bg-gray-300 mx-1 self-center" />

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleBulletList().run()}
                  isActive={editor?.isActive('bulletList')}
                  disabled={!editor}
                  title="Bullet List"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                  isActive={editor?.isActive('orderedList')}
                  disabled={!editor}
                  title="Numbered List"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h10M7 16h10M4 6v.01M4 12v.01M4 18v.01" />
                  </svg>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                  isActive={editor?.isActive('blockquote')}
                  disabled={!editor}
                  title="Quote"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </ToolbarButton>

                <div className="w-px h-6 bg-gray-300 mx-1 self-center" />

                <ToolbarButton
                  onClick={() => editor?.chain().focus().undo().run()}
                  disabled={!editor?.can().undo()}
                  title="Undo (Ctrl+Z)"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                  </svg>
                </ToolbarButton>

                <ToolbarButton
                  onClick={() => editor?.chain().focus().redo().run()}
                  disabled={!editor?.can().redo()}
                  title="Redo (Ctrl+Y)"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 10h-10a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
                  </svg>
                </ToolbarButton>
              </div>

              {/* Editor Content Area */}
              <div className="border border-t-0 border-gray-300 rounded-b-lg bg-white">
                <EditorContent editor={editor} />
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <Link
                to="/policies"
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Creating...' : 'Create Policy'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

export default PolicyNew;
