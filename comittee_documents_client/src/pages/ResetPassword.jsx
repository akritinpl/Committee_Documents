import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from '../api';
import * as cls from "../styles/classes"

function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [tokenValid, setTokenValid] = useState(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  useEffect(() => {
    if (!token) { setTokenValid(false); return; }
    api.post('/validate-reset-token', { token })
      .then(() => setTokenValid(true))
      .catch(() => setTokenValid(false));
  }, [token]);

  const validatePassword = (pw) => {
    const rules = [];
    if (pw.length < 8) rules.push("At least 8 characters");
    if (!/[A-Z]/.test(pw)) rules.push("At least one uppercase letter");
    if (!/[a-z]/.test(pw)) rules.push("At least one lowercase letter");
    if (!/[0-9]/.test(pw)) rules.push("At least one number");
    if (!/[^A-Za-z0-9]/.test(pw)) rules.push("At least one special character");
    return rules;
  };

  const getStrength = () => {
    const errs = validatePassword(password);
    if (!password) return null;
    if (errs.length === 0) return { level: 3, label: "Strong", color: "#16a34a" };
    if (errs.length <= 2) return { level: 2, label: "Medium", color: "#e8632a" };
    return { level: 1, label: "Weak", color: "#ef4444" };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = {};
    const pwErrors = validatePassword(password);
    if (pwErrors.length > 0) newErrors.password = pwErrors;
    if (password !== confirmPassword) newErrors.confirmPassword = "Passwords do not match";
    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }
    setErrors({});
    setApiError('');
    setLoading(true);
    try {
      await api.post('/reset-password', { token, password });
      setSuccess(true);
    } catch (err) {
      setApiError(err.response?.data?.error || 'Invalid or expired reset link');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full px-4 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-sm text-blue-950 placeholder-gray-300 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:bg-white transition";
  const labelClass = "text-xs font-semibold text-blue-950 uppercase tracking-widest";
  const btnClass = "w-full py-2.5 mt-1 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-sm font-semibold rounded-lg shadow-sm shadow-orange-200 transition disabled:opacity-50 disabled:cursor-not-allowed";
  const strength = getStrength();

  const card = (content) => (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md overflow-hidden">
        <div className="px-8 py-10">{content}</div>
      </div>
    </div>
  );

  // checking token
  if (tokenValid === null) return card(
    <div className="flex flex-col items-center text-center gap-4">
      <p className="text-sm text-gray-400">Validating your reset link...</p>
    </div>
  );

  // if invalid or expired token
  if (tokenValid === false) return card(
    <div className="flex flex-col items-center text-center gap-4">
      <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mb-2">
        <span className="text-2xl">❌</span>
      </div>
      <h2 className="text-2xl font-bold text-blue-950">Link Expired</h2>
      <p className="text-sm text-gray-400">
        This reset link is invalid or has already been used. Please request a new one.
      </p>
      <button
        onClick={() => navigate('/login')}
        className="w-full py-2.5 mt-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg transition"
      >
        Back to Login
      </button>
    </div>
  );

  // valid token — show form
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

          {success ? (
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 bg-green-50 rounded-full flex items-center justify-center mb-2">
                <span className="text-2xl">✅</span>
              </div>
              <h2 className="text-2xl font-bold text-blue-950">Password Reset!</h2>
              <p className="text-sm text-gray-400">
                Your password has been updated successfully. You can now log in with your new password.
              </p>
              <button
                onClick={() => navigate('/login')}
                className={btnClass}
              >
                Go to Login →
              </button>
            </div>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-blue-950 mb-1">Reset password</h2>
              <p className="text-sm text-gray-400 mb-8">Enter your new password below.</p>

              {apiError && (
                <div className="mb-4 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-500 text-xs">{apiError}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-5" autoComplete="on">

                {/* New Password */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reset-new-password" className={labelClass}>New Password</label>
                  <input
                    id="reset-new-password"
                    name="new-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    className={inputClass}
                  />
                  {password && (
                    <>
                      {strength && (
                        <>
                          <div className="flex gap-1 mt-1">
                            {[1, 2, 3].map((i) => (
                              <div key={i} className="h-1 flex-1 rounded-full transition-all"
                                style={{ background: i <= strength.level ? strength.color : '#e5e7eb' }} />
                            ))}
                          </div>
                          <span className="text-xs font-medium mt-1" style={{ color: strength.color }}>
                            {strength.label}
                          </span>
                        </>
                      )}
                      <ul className="mt-2 flex flex-col gap-1">
                        {[
                          { rule: password.length >= 8, label: 'At least 8 characters' },
                          { rule: /[A-Z]/.test(password), label: 'At least one uppercase letter' },
                          { rule: /[a-z]/.test(password), label: 'At least one lowercase letter' },
                          { rule: /[0-9]/.test(password), label: 'At least one number' },
                          { rule: /[^A-Za-z0-9]/.test(password), label: 'At least one special character' },
                        ].map((item, i) => (
                          <li key={i} className="text-xs flex items-center gap-1.5" style={{ color: item.rule ? '#16a34a' : '#9ca3af' }}>
                            {item.rule ? '✓' : '•'} {item.label}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="reset-confirm-password" className={labelClass}>Confirm Password</label>
                  <input
                    id="reset-confirm-password"
                    name="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className={inputClass}
                  />
                  {errors.confirmPassword && (
                    <span className="text-red-500 text-xs">{errors.confirmPassword}</span>
                  )}
                </div>

                <button type="submit" disabled={loading} className={btnClass}>
                  {loading ? 'Resetting...' : 'Reset Password →'}
                </button>

              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default ResetPassword;