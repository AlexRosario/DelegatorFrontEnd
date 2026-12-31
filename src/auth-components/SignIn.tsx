import { useEffect, useState } from 'react';
import { Requests } from '../api';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthInfo } from '../providers/AuthProvider';
import { PasswordInput } from './PasswordInput';
import { RememberMe } from './RememberMe';

export const SignIn = () => {
  const [name, setName] = useState('');
  const [pWord, setPWord] = useState('');
  const [remember, setRemember] = useState(false);
  const { setUser } = useAuthInfo();

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.state) {
      setName(location.state.username || '');
      setPWord(location.state.password || '');
    }
  }, [location.state]);

  const handleSignIn = async () => {
    await Requests.loginUser({ username: name, password: pWord, remember })
      .then(async (data) => {
        if (!data) {
          throw new Error('User not found or incorrect password');
        }

        // Session JWT arrives as an httpOnly cookie (never touchable from JS);
        // the vote log is server-seeded by BillProvider on mount. Only the
        // PII-free user object persists client-side.
        localStorage.setItem('user', JSON.stringify(data.userInfo));

        setUser(data.userInfo);
        navigate('/bills', {
          state: data.address
        });
      })
      .catch((err) => {
        toast.error(
          err.message === 'too_many_logins'
            ? 'Too many failed sign-in attempts. Please wait 15 minutes and try again.'
            : err.message === 'email_unverified'
              ? "This account's email was never verified. Please create a new account."
              : 'No matching credentials found'
        );
        console.error('Fetch error:', err.message);
      });
  };

  return (
    <>
      <form
        className="sign-in-field"
        onSubmit={(e) => {
          e.preventDefault();
          handleSignIn();
        }}
      >
        <input
          className="name"
          type="text"
          name="name"
          placeholder="Username"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <PasswordInput
          className="password"
          name="password"
          placeholder="Password"
          autoComplete="current-password"
          value={pWord}
          onChange={(e) => setPWord(e.target.value)}
        />

        <RememberMe checked={remember} onChange={setRemember} />

        <button type="submit">Sign In</button>
        <Link to="/forgot-password" className="sign-in-forgot">
          Forgot your password or username?
        </Link>
      </form>
    </>
  );
};
