import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from '../context/AuthContext';
import api from '../api';

const inputClass = "w-full px-4 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition";
const labelClass = "text-xs font-semibold text-blue-950 uppercase tracking-widest";
const btnClass = "w-full py-2.5 mt-1 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-sm font-semibold rounded-lg shadow-sm shadow-orange-200 transition disabled:opacity-50 disabled:cursor-not-allowed";

function Auth() {
  // steps: login, forgot password, email sent to reset password
  const [step, setStep] = useState('login');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // login const
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginErrors, setLoginErrors] = useState({});

  // forgot password const
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState('');

  const navigate = useNavigate();
  const { login } = useAuth();

  const goTo = (s) => { setApiError(''); setStep(s); };

  // login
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

  // Forgot password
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
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md overflow-hidden">
        <div className="px-8 py-10">

          {/* Logo */}
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 bg-blue-950 rounded-lg flex items-center justify-center">
              <span className="text-orange-400 font-bold text-sm">C</span>
            </div>
            <span className="text-blue-950 font-semibold text-lg tracking-wide">APPC ChatBot</span>
          </div>

          {apiError && (
            <div className="mb-4 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-500 text-xs">{apiError}</p>
            </div>
          )}

          {/* Login */}
          {step === 'login' && (
            <>
              <h2 className="text-2xl font-bold text-blue-950 mb-1">Welcome back</h2>
              <p className="text-sm text-gray-400 mb-8">
                No account?{" "}
                <button onClick={() => navigate('/signup')} className="text-orange-500 font-medium hover:text-orange-600 transition-colors">
                  Sign up
                </button>
              </p>

              <form onSubmit={handleLoginSubmit} className="flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Email</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@gettysburg.edu" className={inputClass} />
                  {loginErrors.email && <span className="text-red-500 text-xs">{loginErrors.email}</span>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className={labelClass}>Password</label>
                    <button type="button" onClick={() => goTo('forgot')} className="text-xs text-orange-500 hover:text-orange-600 font-medium transition-colors">
                      Forgot password?
                    </button>
                  </div>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" className={inputClass} />
                  {loginErrors.password && <span className="text-red-500 text-xs">{loginErrors.password}</span>}
                </div>

                <button type="submit" disabled={loading} className={btnClass}>
                  {loading ? 'Logging in...' : 'Login →'}
                </button>
              </form>
            </>
          )}

          {/* Forgot Password */}
          {step === 'forgot' && (
            <>
              <button onClick={() => goTo('login')} className="text-xs text-gray-400 hover:text-blue-950 mb-6 flex items-center gap-1 transition-colors">
                ← Back to login
              </button>
              <h2 className="text-2xl font-bold text-blue-950 mb-1">Forgot password?</h2>
              <p className="text-sm text-gray-400 mb-8">Enter your email and we'll send you a reset link.</p>

              <form onSubmit={handleForgotSubmit} className="flex flex-col gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className={labelClass}>Email</label>
                  <input type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="you@gettysburg.edu" className={inputClass} />
                  {forgotError && <span className="text-red-500 text-xs">{forgotError}</span>}
                </div>
                <button type="submit" disabled={loading} className={btnClass}>
                  {loading ? 'Sending...' : 'Send Reset Link →'}
                </button>
              </form>
            </>
          )}

          {/* Reset password: email sent */}
          {step === 'sent' && (
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 bg-orange-50 rounded-full flex items-center justify-center mb-2">
                <span className="text-2xl">📧</span>
              </div>
              <h2 className="text-2xl font-bold text-blue-950">Check your email</h2>
              <p className="text-sm text-gray-400">
                If <span className="text-blue-950 font-medium">{forgotEmail}</span> is registered,
                you'll receive a reset link shortly. It expires in 30 minutes.
              </p>
              <button onClick={() => goTo('login')} className={`${btnClass} mt-2`}>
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