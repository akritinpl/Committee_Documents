import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from '../context/AuthContext';
import api from '../api';

const inputClass = "w-full px-4 py-2.5 rounded-lg border border-silver bg-alabaster text-sm text-black placeholder-silver outline-none focus:border-orange focus:ring-2 focus:ring-orange/10 focus:bg-white transition";
const labelClass = "text-xs font-semibold text-navy uppercase tracking-widest";

function Auth() {
  // steps: login | forgot | sent
  const [step, setStep] = useState('login');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginErrors, setLoginErrors] = useState({});

  // forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState('');

  const navigate = useNavigate();
  const { login } = useAuth();

  const goTo = (s) => { setApiError(''); setStep(s); };

  // ── Login ────────────────────────────────────
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!email.trim()) errs.email = 'Email is required';
    if (!password) errs.password = 'Password is required';
    if (Object.keys(errs).length) { setLoginErrors(errs); return; }
    setLoginErrors({});
    setApiError('');
    setLoading(true);
    try {
      const res = await api.post('/login', { email, password });
      login(
        { user_id: res.data.user_id, email: res.data.email, first_name: res.data.first_name, last_name: res.data.last_name },
        res.data.token.access
      );
      navigate('/chat');
    } catch (err) {
      setApiError(err.response?.data?.error || 'Something went wrong');
    } finally { setLoading(false); }
  };

  // ── Forgot Password ──────────────────────────
  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!forgotEmail.trim()) { setForgotError('Email is required'); return; }
    setForgotError('');
    setApiError('');
    setLoading(true);
    try {
      await api.post('/forgot-password', { email: forgotEmail });
      goTo('sent');
    } catch (err) {
      setApiError(err.response?.data?.error || 'Something went wrong');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-alabaster flex items-center justify-center px-4 py-10 font-heading">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md overflow-hidden">
        <div className="px-8 py-10">

          {/* Logo */}
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 bg-navy rounded-lg flex items-center justify-center">
              <span className="text-orange font-bold text-sm">C</span>
            </div>
            <span className="text-navy font-semibold text-lg tracking-wide">APPC ChatBot</span>
          </div>

          {/* API error banner */}
          {apiError && (
            // bg-red-50 border-red-200 → brand red equivalents
            <div className="mb-4 px-4 py-2.5 bg-red/10 border border-red/30 rounded-lg">
              <p className="text-red text-xs">{apiError}</p>
            </div>
          )}

          {/* ── Login ── */}
          {step === 'login' && (
            <>
              <p className="text-sm text-grey mb-8">
                No account?{" "}
                <button
                  onClick={() => navigate('/signup')}
                  className="text-orange font-medium hover:opacity-75 transition-opacity"
                >
                  Sign up
                </button>
              </p>

              <form onSubmit={handleLoginSubmit} className="flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@gettysburg.edu"
                    className={inputClass}
                  />
                  {loginErrors.email && (
                    <span className="text-red text-xs">{loginErrors.email}</span>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className={labelClass}>Password</label>
                    <button
                      type="button"
                      onClick={() => goTo('forgot')}
                      className="text-xs text-orange hover:opacity-75 font-medium transition-opacity"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={inputClass}
                  />
                  {loginErrors.password && (
                    <span className="text-red text-xs">{loginErrors.password}</span>
                  )}
                </div>

                <button type="submit" disabled={loading} className="btn-primary">
                  {loading ? 'Logging in...' : 'Login →'}
                </button>
              </form>
            </>
          )}

          {/* ── Forgot Password ── */}
          {step === 'forgot' && (
            <>
              <button
                onClick={() => goTo('login')}
                className="text-xs text-grey hover:text-navy mb-6 flex items-center gap-1 transition-colors"
              >
                ← Back to login
              </button>
              <h2 className="text-2xl font-bold text-navy mb-1">Forgot password?</h2>
              <p className="text-sm text-grey mb-8">
                Enter your email and we'll send you a reset link.
              </p>

              <form onSubmit={handleForgotSubmit} className="flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Email</label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={e => setForgotEmail(e.target.value)}
                    placeholder="you@gettysburg.edu"
                    className={inputClass}
                  />
                  {forgotError && (
                    <span className="text-red text-xs">{forgotError}</span>
                  )}
                </div>
                <button type="submit" disabled={loading} className="btn-primary">
                  {loading ? 'Sending...' : 'Send Reset Link →'}
                </button>
              </form>
            </>
          )}

          {/* ── Email Sent ── */}
          {step === 'sent' && (
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 bg-orange/10 rounded-full flex items-center justify-center mb-2">
                <span className="text-2xl">📧</span>
              </div>
              <h2 className="text-2xl font-bold text-navy">Check your email</h2>
              <p className="text-sm text-grey">
                If{" "}
                <span className="text-navy font-medium">{forgotEmail}</span>{" "}
                is registered, you'll receive a reset link shortly. It expires in 30 minutes.
              </p>
              <button onClick={() => goTo('login')} className="btn-primary mt-2">
                Back to Login
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

export default Auth;