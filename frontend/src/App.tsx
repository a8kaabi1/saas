import { Routes, Route } from 'react-router-dom'

function App() {
  return (
    <div className="min-h-screen bg-background">
      <Routes>
        <Route path="/" element={
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center">
              <h1 className="text-4xl font-bold text-primary mb-4">AuditAI</h1>
              <p className="text-lg text-muted-foreground mb-8">
                AI-Powered Compliance Audit Platform
              </p>
              <div className="space-x-4">
                <a
                  href="/login"
                  className="inline-flex items-center justify-center px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Login
                </a>
                <a
                  href="/register"
                  className="inline-flex items-center justify-center px-6 py-3 border border-primary text-primary rounded-lg hover:bg-primary/5 transition-colors"
                >
                  Start Free Trial
                </a>
              </div>
            </div>
          </div>
        } />
        <Route path="/login" element={<div className="p-8">Login Page (Coming Soon)</div>} />
        <Route path="/register" element={<div className="p-8">Registration Page (Coming Soon)</div>} />
        <Route path="/dashboard" element={<div className="p-8">Dashboard (Coming Soon)</div>} />
        <Route path="*" element={
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center">
              <h1 className="text-6xl font-bold text-gray-300 mb-4">404</h1>
              <p className="text-lg text-muted-foreground">Page not found</p>
              <a href="/" className="text-primary hover:underline mt-4 inline-block">
                Go Home
              </a>
            </div>
          </div>
        } />
      </Routes>
    </div>
  )
}

export default App
