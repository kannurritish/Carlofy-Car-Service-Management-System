import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Logo } from '../components/Logo';
import { Footer } from '../components/Footer';
import { api } from '../lib/api';

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      const res = await api.post('/auth/forgot-password', { email }, { timeout: 90000 });
      setSubmittedMessage(
        res.data?.message || 'If this email is registered, your request has been sent to the admin'
      );
    } catch (err: any) {
      if (err.code === 'ECONNABORTED') {
        setError('Server took too long to respond. Please try again.');
      } else if (typeof err.response?.data === 'string' && err.response.data.trim()) {
        setError(err.response.data);
      } else if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError('Unable to submit password reset request. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-24 relative overflow-hidden">
      <motion.button
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        onClick={() => navigate('/login')}
        className="absolute top-6 left-6 md:top-8 md:left-8 flex items-center space-x-3 text-slate-500 hover:text-white transition-colors group z-50"
      >
        <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-white/5 flex items-center justify-center border border-white/10 group-hover:bg-white/10 transition-colors">
          <ArrowLeft className="w-4 h-4 md:w-5 md:h-5" />
        </div>
        <span className="text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] italic">Back to Login</span>
      </motion.button>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-[480px] glass-card p-10 md:p-14 relative z-10"
      >
        <div className="text-center mb-10">
          <Link to="/" className="inline-flex items-center justify-center mb-8 hover:opacity-80 transition-opacity">
            <Logo size="lg" className="flex-col space-x-0 space-y-4" />
          </Link>
          <h1 className="text-3xl font-black text-white tracking-tight uppercase italic">Forgot Password</h1>
          <p className="text-slate-400 text-xs font-medium mt-3 leading-relaxed">
            Enter your email and the admin will create a new password for you
          </p>
        </div>

        {error && (
          <div className="mb-8 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs font-bold text-center">
            {error}
          </div>
        )}

        {submittedMessage ? (
          <div className="text-center space-y-6">
            <div className="p-6 bg-accent/10 border border-accent/20 rounded-2xl space-y-3">
              <CheckCircle2 className="w-8 h-8 text-accent mx-auto" />
              <p className="text-sm font-bold text-white">{submittedMessage}</p>
              <p className="text-xs text-slate-400">The admin will contact you with your new password.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="btn-primary w-full"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="space-y-2">
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@example.com"
                disabled={loading}
              />
            </div>
            {loading && (
              <p className="text-xs font-bold text-accent text-center animate-pulse">
                Sending request, the server may take a moment...
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? 'Sending Request...' : 'Send request to admin'}
            </button>
          </form>
        )}

        <div className="mt-12 text-center">
          <p className="text-slate-500 font-bold text-sm">
            Remembered your password?{' '}
            <Link to="/login" className="text-accent hover:underline ml-1 italic font-black uppercase tracking-tight">
              Sign In
            </Link>
          </p>
        </div>
      </motion.div>

      <div className="mt-16 w-full max-w-4xl">
        <Footer />
      </div>
    </div>
  );
};
