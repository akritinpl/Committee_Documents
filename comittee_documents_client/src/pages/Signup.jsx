import { useState, useRef, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from '../api';
import { useAuth } from '../context/AuthContext';
import * as cls from "../styles/classes"

const otpStyles = `
  .otp-inputs { display: flex; gap: 10px; justify-content: center; margin-bottom: 28px; }
  .otp-input {
    width: 52px; height: 56px; text-align: center; font-size: 22px; font-weight: 600;
    color: #043371; border: 1.5px solid #C0C0C0; border-radius: 10px;
    background: #F5F5F5; outline: none; transition: border-color 0.2s, box-shadow 0.2s;
  }
  .otp-input:focus { border-color: #CC4E00; box-shadow: 0 0 0 3px rgba(204,78,0,0.08); background: #fff; }
  .otp-input.filled { border-color: #043371; background: #fff; }
`;


function Signup() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token');

  // step: request-otp | verify-otp | details
  const [step, setStep] = useState('request-otp');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // shared across all signup steps
  const [signupEmail, setSignupEmail] = useState('');

  // OTP state
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const inputs = useRef([]);

  // details state
  const [details, setDetails] = useState({ firstName: '', lastName: '', password: '', confirmPassword: '' });
  const [detailErrors, setDetailErrors] = useState({});

  const navigate = useNavigate();
  const { login } = useAuth();

  const goTo = (s) => { setApiError(''); setStep(s); };

  // auto-redirect when OTP expires after 5 minutes
  useEffect(() => {
    if (step !== 'verify-otp') return;
    const expiry = setTimeout(() => {
      setOtp(['', '', '', '', '', '']);
      setApiError('Your OTP has expired. Please sign up again.');
      goTo('request-otp');
    }, 5 * 60 * 1000);
    return () => clearTimeout(expiry);
  }, [step]);

  // ── Request OTP ──────────────────────────────
  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!signupEmail.trim()) { setApiError('Email is required'); return; }
    if (!/gettysburg\.edu$/i.test(signupEmail)) { setApiError('Please use a Gettysburg College email'); return; }
    setApiError('');
    setLoading(true);
    try {
      await api.post('/request-otp', { email: signupEmail });
      goTo('verify-otp');
    } catch (err) {
      setApiError(err.response?.data?.error || 'Something went wrong');
    } finally { setLoading(false); }
  };

  // ── Verify OTP ───────────────────────────────
  const handleOtpChange = (val, index) => {
    if (!/^[0-9]*$/.test(val)) return;
    const newOtp = [...otp];
    newOtp[index] = val.slice(-1);
    setOtp(newOtp);
    setOtpError('');
    if (val && index < 5) inputs.current[index + 1].focus();
  };

  const handleOtpKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) inputs.current[index - 1].focus();
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    const newOtp = [...otp];
    pasted.split('').forEach((char, i) => { newOtp[i] = char; });
    setOtp(newOtp);
    if (pasted.length < 6) inputs.current[pasted.length]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const code = otp.join('');
    if (code.length < 6) { setOtpError('Please enter the full 6-digit code'); return; }
    setOtpError('');
    setLoading(true);
    try {
      await api.post('/verify-otp', { email: signupEmail, otp: code });
      goTo('details');
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Something went wrong');
    } finally { setLoading(false); }
  };

  const handleResendOtp = async () => {
    setResendTimer(30);
    const interval = setInterval(() => {
      setResendTimer((t) => { if (t <= 1) { clearInterval(interval); return 0; } return t - 1; });
    }, 1000);
    try {
      await api.post('/resend-otp', { email: signupEmail });
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to resend OTP';
      if (err.response?.status === 400) {
        setOtp(['', '', '', '', '', '']);
        setResendTimer(0);
        setApiError(msg);
        goTo('request-otp');
      } else {
        setOtpError(msg);
      }
    }
  };

  // ── Details ──────────────────────────────────
  const validatePassword = (pw) => {
    const rules = [];
    if (pw.length < 8) rules.push('At least 8 characters');
    if (!/[A-Z]/.test(pw)) rules.push('At least one uppercase letter');
    if (!/[a-z]/.test(pw)) rules.push('At least one lowercase letter');
    if (!/[0-9]/.test(pw)) rules.push('At least one number');
    if (!/[^A-Za-z0-9]/.test(pw)) rules.push('At least one special character');
    return rules;
  };

  const getStrength = () => {
    const errs = validatePassword(details.password);
    if (!details.password) return null;
    if (errs.length === 0) return { level: 3, label: 'Strong', color: '#16a34a' };
    if (errs.length <= 2) return { level: 2, label: 'Medium', color: '#e8632a' };
    return { level: 1, label: 'Weak', color: '#ef4444' };
  };

  const handleDetailsSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!details.firstName.trim()) errs.firstName = 'Required';
    if (!details.lastName.trim()) errs.lastName = 'Required';
    const pwErrs = validatePassword(details.password);
    if (pwErrs.length > 0) errs.password = pwErrs;
    if (details.password !== details.confirmPassword) errs.confirmPassword = 'Passwords do not match';
    if (Object.keys(errs).length) { setDetailErrors(errs); return; }
    setDetailErrors({});
    setApiError('');
    setLoading(true);
    try {
      await api.post('/signup', {
        email: signupEmail,
        password: details.password,
        first_name: details.firstName,
        last_name: details.lastName,
        ...(inviteToken && { token: inviteToken }),
      });
      const loginRes = await api.post('/login', {
        email: signupEmail,
        password: details.password,
      });
      login(
        {
          user_id: loginRes.data.user_id,
          email: loginRes.data.email,
          first_name: loginRes.data.first_name,
          last_name: loginRes.data.last_name,
        },
        loginRes.data.token.access
      );
      navigate('/chat');
    } catch (err) {
      setApiError(err.response?.data?.error || 'Something went wrong');
    } finally { setLoading(false); }
  };

  const strength = getStrength();

  return (
    <div className="min-h-screen bg-alabaster flex items-center justify-center px-4 py-10">
      <style>{otpStyles}</style>
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md overflow-hidden">
        <div className="px-8 py-10">

          {/* Logo */}
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 bg-navy rounded-lg flex items-center justify-center">
              <span className="text-G_orange font-bold text-sm">C</span>
            </div>
            <span className="text-navy font-semibold text-lg tracking-wide">APPC ChatBot</span>
          </div>

          {/* API error banner */}
          {apiError && (
            <div className="mb-4 px-4 py-2.5 bg-red/10 border border-red/30 rounded-lg">
              <p className="text-red text-xs">{apiError}</p>
            </div>
          )}

          {/* ── Step 1: Request OTP ── */}
          {step === 'request-otp' && (
            <>
              <button
                onClick={() => navigate('/login')}
                className="text-xs text-grey hover:text-navy mb-6 flex items-center gap-1 transition-colors"
              >
                ← Back to login
              </button>
              <h2 className="text-2xl font-bold text-navy mb-1">Create an account</h2>
              <p className="text-sm text-grey mb-8">Enter your Gettysburg email to get started.</p>

              <form onSubmit={handleRequestOtp} className="flex flex-col gap-5" autoComplete="on">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="signup-email" className={cls.labelClass}>Gettysburg Email</label>
                  <input
                    id="signup-email"
                    name="email"
                    type="email"
                    value={signupEmail}
                    onChange={e => setSignupEmail(e.target.value)}
                    placeholder="you@gettysburg.edu"
                    autoComplete="email"
                    className={cls.inputClass}
                  />
                </div>
                <button type="submit" disabled={loading} className={cls.btnPrimary}>
                  {loading ? 'Sending OTP...' : 'Continue →'}
                </button>
              </form>
            </>
          )}

          {/* ── Step 2: Verify OTP ── */}
          {step === 'verify-otp' && (
            <>
              <button
                onClick={() => goTo('request-otp')}
                className="text-xs text-grey hover:text-navy mb-6 flex items-center gap-1 transition-colors"
              >
                ← Back
              </button>
              <h2 className="text-2xl font-bold text-navy mb-1">Check your email</h2>
              <p className="text-sm text-grey mb-8">
                We sent a 6-digit code to{' '}
                <span className="text-navy font-medium">{signupEmail}</span>. It expires in 5 minutes.
              </p>

              <form onSubmit={handleVerifyOtp}>
                <div className="otp-inputs" onPaste={handleOtpPaste}>
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={el => (inputs.current[i] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={e => handleOtpChange(e.target.value, i)}
                      onKeyDown={e => handleOtpKeyDown(e, i)}
                      autoComplete={i === 0 ? "one-time-code" : "off"}
                      className={`otp-input ${digit ? 'filled' : ''}`}
                    />
                  ))}
                </div>

                {otpError && (
                  <p className="text-red text-xs text-center mb-4">{otpError}</p>
                )}

                <button
                  type="submit"
                  disabled={otp.join('').length < 6 || loading}
                  className={`${cls.btnPrimary} !w-auto px-10 mx-auto block`}
                >
                  {loading ? 'Verifying...' : 'Verify →'}
                </button>
              </form>

              <div className="mt-5 text-center text-sm text-grey">
                Didn't receive it?{' '}
                <button
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0}
                  className="text-G_orange font-medium hover:opacity-75 disabled:text-grey transition-opacity"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}
                </button>
              </div>
            </>
          )}

          {/* ── Step 3: Details ── */}
          {step === 'details' && (
            <>
              <button
                onClick={() => goTo('verify-otp')}
                className="text-xs text-grey hover:text-navy mb-6 flex items-center gap-1 transition-colors"
              >
                ← Back
              </button>
              <h2 className="text-2xl font-bold text-navy mb-1">Complete your profile</h2>
              <p className="text-sm text-grey mb-8">Almost there! Just a few more details.</p>

              <form onSubmit={handleDetailsSubmit} className="flex flex-col gap-4" autoComplete="on">

                {/* First / Last name */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="signup-given-name" className={cls.labelClass}>First Name</label>
                    <input
                      id="signup-given-name"
                      name="given-name"
                      type="text"
                      value={details.firstName}
                      onChange={e => setDetails({ ...details, firstName: e.target.value })}
                      placeholder="Jane"
                      autoComplete="given-name"
                      className={cls.inputClass}
                    />
                    {detailErrors.firstName && (
                      <span className="text-red text-xs">{detailErrors.firstName}</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="signup-family-name" className={cls.labelClass}>Last Name</label>
                    <input
                      id="signup-family-name"
                      name="family-name"
                      type="text"
                      value={details.lastName}
                      onChange={e => setDetails({ ...details, lastName: e.target.value })}
                      placeholder="Doe"
                      autoComplete="family-name"
                      className={cls.inputClass}
                    />
                    {detailErrors.lastName && (
                      <span className="text-red text-xs">{detailErrors.lastName}</span>
                    )}
                  </div>
                </div>

                {/* Password */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="signup-new-password" className={cls.labelClass}>Password</label>
                  <input
                    id="signup-new-password"
                    name="new-password"
                    type="password"
                    value={details.password}
                    onChange={e => setDetails({ ...details, password: e.target.value })}
                    placeholder="Create a password"
                    autoComplete="new-password"
                    className={cls.inputClass}
                  />
                  {details.password && (
                    <>
                      {strength && (
                        <>
                          <div className="flex gap-1 mt-1">
                            {[1, 2, 3].map(i => (
                              <div
                                key={i}
                                className="h-1 flex-1 rounded-full transition-all"
                                style={{ background: i <= strength.level ? strength.color : '#C0C0C0' }}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-medium mt-1" style={{ color: strength.color }}>
                            {strength.label}
                          </span>
                        </>
                      )}
                      <ul className="mt-2 flex flex-col gap-1">
                        {[
                          { rule: details.password.length >= 8,        label: 'At least 8 characters' },
                          { rule: /[A-Z]/.test(details.password),       label: 'At least one uppercase letter' },
                          { rule: /[a-z]/.test(details.password),       label: 'At least one lowercase letter' },
                          { rule: /[0-9]/.test(details.password),       label: 'At least one number' },
                          { rule: /[^A-Za-z0-9]/.test(details.password),  label: 'At least one special character' },
                        ].map((item, i) => (
                          <li
                            key={i}
                            className="text-xs flex items-center gap-1.5"
                            style={{ color: item.rule ? '#16a34a' : '#747474' }}
                          >
                            {item.rule ? '✓' : '•'} {item.label}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                {/* Confirm password */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="signup-confirm-password" className={cls.labelClass}>Confirm Password</label>
                  <input
                    id="signup-confirm-password"
                    name="confirm-password"
                    type="password"
                    value={details.confirmPassword}
                    onChange={e => setDetails({ ...details, confirmPassword: e.target.value })}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    className={cls.inputClass}
                  />
                  {detailErrors.confirmPassword && (
                    <span className="text-red text-xs">{detailErrors.confirmPassword}</span>
                  )}
                </div>

                <button type="submit" disabled={loading} className={cls.btnPrimary}>
                  {loading ? 'Creating account...' : 'Create Account →'}
                </button>

              </form>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

export default Signup;