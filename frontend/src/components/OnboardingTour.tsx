import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/api';

interface TourStep {
  id: number;
  title: string;
  description: string;
  targetArea: string;
  action?: {
    label: string;
    link?: string;
  };
}

const tourSteps: TourStep[] = [
  {
    id: 1,
    title: 'Welcome to AuditAI!',
    description: 'This quick tour will help you get started with AI compliance auditing. Let\'s walk through the key features.',
    targetArea: 'welcome',
  },
  {
    id: 2,
    title: 'Your Dashboard',
    description: 'The Dashboard gives you an overview of your compliance status, including active audits, risk distribution, and action items.',
    targetArea: 'dashboard',
  },
  {
    id: 3,
    title: 'AI Systems Inventory',
    description: 'Register your AI systems here. Track deployment status, risk classification, and compliance history for each system.',
    targetArea: 'ai-systems',
    action: {
      label: 'Add AI System',
      link: '/ai-systems',
    },
  },
  {
    id: 4,
    title: 'Create Your First Audit',
    description: 'Start a compliance audit to assess your AI systems against frameworks like EU AI Act, ISO 42001, and more.',
    targetArea: 'audits',
    action: {
      label: 'Start Audit',
      link: '/audits/new',
    },
  },
  {
    id: 5,
    title: 'Risk Register',
    description: 'Track and manage risks associated with your AI systems. Create action items and assign owners for remediation.',
    targetArea: 'risks',
    action: {
      label: 'View Risks',
      link: '/risks',
    },
  },
  {
    id: 6,
    title: 'Policy Management',
    description: 'Create and manage compliance policies with version control and approval workflows.',
    targetArea: 'policies',
    action: {
      label: 'Create Policy',
      link: '/policies',
    },
  },
  {
    id: 7,
    title: 'You\'re All Set!',
    description: 'You\'re ready to start your AI compliance journey. Click "Get Started" to explore the dashboard or create your first audit.',
    targetArea: 'complete',
    action: {
      label: 'Get Started',
    },
  },
];

// Public routes where onboarding tour should NOT show
const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/pricing',
  '/verify-certificate',
  '/accept-invitation',
  '/access-denied',
  '/terms',
  '/privacy',
];

export function OnboardingTour() {
  const { token, user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [currentStep, setCurrentStep] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  // Check if we should show the onboarding tour
  useEffect(() => {
    // Don't show on public routes
    const isPublicRoute = PUBLIC_ROUTES.some(route =>
      location.pathname === route || location.pathname.startsWith(route + '/')
    );

    if (user && user.onboardingCompleted === false && !isPublicRoute) {
      setIsVisible(true);
    } else {
      setIsVisible(false);
    }
  }, [user, location.pathname]);

  const handleNext = () => {
    if (currentStep < tourSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSkip = async () => {
    await completeOnboarding();
  };

  const handleComplete = async () => {
    const step = tourSteps[currentStep];

    if (currentStep === tourSteps.length - 1) {
      await completeOnboarding();
    } else if (step.action?.link) {
      navigate(step.action.link);
      handleNext();
    } else {
      handleNext();
    }
  };

  const completeOnboarding = async () => {
    setIsCompleting(true);
    try {
      const response = await fetch(`${API_URL}/api/users/complete-onboarding`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        setIsVisible(false);
        // Refresh user data to update onboardingCompleted status
        if (refreshUser) {
          await refreshUser();
        }
      }
    } catch (error) {
      console.error('Failed to complete onboarding:', error);
    } finally {
      setIsCompleting(false);
    }
  };

  if (!isVisible) {
    return null;
  }

  const step = tourSteps[currentStep];
  const progress = ((currentStep + 1) / tourSteps.length) * 100;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full mx-4 overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 bg-gray-200">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Header */}
        <div className="px-6 pt-6 pb-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">
              Step {currentStep + 1} of {tourSteps.length}
            </span>
            <button
              onClick={handleSkip}
              className="text-sm text-gray-500 hover:text-gray-700"
              disabled={isCompleting}
            >
              Skip tour
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 pb-6">
          {/* Icon based on step */}
          <div className="mb-4">
            {step.targetArea === 'welcome' && (
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                </svg>
              </div>
            )}
            {step.targetArea === 'dashboard' && (
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
                </svg>
              </div>
            )}
            {step.targetArea === 'ai-systems' && (
              <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
            )}
            {step.targetArea === 'audits' && (
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
            )}
            {step.targetArea === 'risks' && (
              <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
            )}
            {step.targetArea === 'policies' && (
              <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
            )}
            {step.targetArea === 'complete' && (
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            )}
          </div>

          <h2 className="text-xl font-bold text-gray-900 mb-2">
            {step.title}
          </h2>
          <p className="text-gray-600 mb-6">
            {step.description}
          </p>

          {/* Navigation buttons */}
          <div className="flex items-center justify-between">
            <button
              onClick={handlePrevious}
              disabled={currentStep === 0}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                currentStep === 0
                  ? 'text-gray-300 cursor-not-allowed'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              Previous
            </button>

            <div className="flex items-center gap-2">
              {/* Step indicators */}
              {tourSteps.map((_, index) => (
                <div
                  key={index}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    index === currentStep
                      ? 'bg-primary'
                      : index < currentStep
                      ? 'bg-primary/50'
                      : 'bg-gray-300'
                  }`}
                />
              ))}
            </div>

            <button
              onClick={handleComplete}
              disabled={isCompleting}
              className="px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
            >
              {isCompleting
                ? 'Completing...'
                : currentStep === tourSteps.length - 1
                ? step.action?.label || 'Complete'
                : step.action?.label || 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default OnboardingTour;
