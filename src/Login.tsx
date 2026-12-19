import { useEffect, useState, type FormEvent } from 'react';
import './login.css';
import './login-scroll.css';
import { signIn } from './auth';
import { ConsentDocument } from './components/ConsentForm';

export default function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [slide, setSlide] = useState(0);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const slides = [
    { eyebrow: 'TRAINING PROGRESS', title: 'Empowering Teachers, Transforming Classrooms', text: 'One connected platform to plan training, build teaching skills, track progress, and recognize achievements through certification.' },
    { eyebrow: 'CLASSROOM PRACTICE', title: 'Every Training Session Builds a Better Tomorrow', text: 'From training plans to classroom implementation, assessments, and certification—supporting every step of a teacher\'s professional growth' },
    { eyebrow: 'YOUR IMPACT', title: 'Learn. Practice. Grow. Inspire.', text: 'A unified training experience that helps teachers develop digital skills, strengthen classroom practices, and achieve measurable learning outcomes' },
  ];
  useEffect(() => {
    const timer = window.setInterval(() => setSlide(current => (current + 1) % slides.length), 30_000);
    return () => window.clearInterval(timer);
  }, [slides.length]);
  const active = slides[slide];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const identity = String(formData.get('identity') ?? '').trim();
    const password = String(formData.get('password') ?? '');
    if (signIn(identity, password)) {
      window.location.assign(import.meta.env.BASE_URL);
      return;
    }
    setMessage('The user ID or password is incorrect, or this account has been deactivated.');
  }

  return <main className="login-page">
    <section className="login-story" aria-label="About the learning platform">
      <div className="story-orbit orbit-one" /><div className="story-orbit orbit-two" />
      <img className="learning-art" src="/TeacherTraining/assets/empowering-education-learning-cards.png" alt="Learning cards: Empowering Teachers, Transforming Classrooms; Every Training Session Builds a Better Tomorrow; Learn. Practice. Grow. Inspire." />
      <div className="story-copy"><h1>{active.title}</h1><p>{active.text}</p>
        <div className="story-dots" aria-label="Choose a story slide">{slides.map((item, index) => <button key={item.eyebrow} type="button" aria-label={`Show slide ${index + 1}`} aria-pressed={slide === index} onClick={() => setSlide(index)} />)}</div>
      </div>
      <img className="adding-dimensions" src="/TeacherTraining/assets/AddingDimensions.png" alt="Adding Dimensions — Enhancing Teaching for Tomorrow" />
    </section>
    <section className="login-panel">
      {showPrivacy ? <div className="login-policy-content"><button className="login-policy-back" type="button" onClick={() => setShowPrivacy(false)}>Back to sign in</button><ConsentDocument privacy embedded onBack={() => setShowPrivacy(false)} /></div> : <div className="login-content">
        <img className="ernet-logo" src="/TeacherTraining/assets/ernet-client-logo.jpeg" alt="ERNet India — Education & Research Network" />
        <h2>Sign in</h2>
        <form onSubmit={submit}>
          <label htmlFor="login-identity">Email address or mobile number <span>*</span></label>
          <div className="login-input-wrap"><input id="login-identity" name="identity" type="text" placeholder="you@example.com" autoComplete="username" defaultValue="Demo1" required /><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M5.7 18c1.4-2.6 3.5-3.9 6.3-3.9s4.9 1.3 6.3 3.9"/></svg></div>
          <div className="password-label"><label htmlFor="login-password">Password <span>*</span></label></div>
          <div className="login-input-wrap"><input id="login-password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required /><button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.7"/></svg></button></div>
          <button className="login-submit" type="submit">Sign in</button>
          <p className="forgot-password-link"><a href={`${import.meta.env.BASE_URL}#/forgot-password`}>Forgot Password?</a></p>
          {message && <p className="login-message" role="status">{message}</p>}
        </form>
      </div>}
      <footer className="login-footer"><nav aria-label="Policies"><button type="button" onClick={() => setShowPrivacy(value => !value)}>{showPrivacy ? 'Back to sign in' : 'Privacy policy'}</button></nav><span>© 2026 Schoolnet India Limited</span></footer>
    </section>
  </main>;
}
