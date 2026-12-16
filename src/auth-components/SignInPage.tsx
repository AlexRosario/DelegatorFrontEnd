import { Link } from 'react-router-dom';
import { SignIn } from './SignIn';
// main-logo.png trimmed to the art, so it lines up with the text's left edge and the quote sits right under it.
import mainLogo from '../assets/main-logo-cropped.png';

export const SignInPage = () => {
	return (
		<div className='sign-in-page'>
			<div className='sign-in-page-hero'>
				<Link
					to='/'
					className='sign-in-page-logo-link'>
					{/* The logo's shape masks a red-to-blue gradient (see .sign-in-page-logo). */}
					<span
						role='img'
						aria-label='Delegator'
						className='sign-in-page-logo'
						style={{ WebkitMaskImage: `url(${mainLogo})`, maskImage: `url(${mainLogo})` }}
					/>
				</Link>
				<p className='sign-in-page-tagline'>
					"...let us never forget that government is ourselves and not an alien power over us. The ultimate rulers of
					our democracy are not a President and Senators and Congressmen and Government officials but the voters of this
					country." <br></br>
					<b>-Franklin D. Roosevelt</b>
				</p>
				<ul className='sign-in-page-features'>
					<li>📜 Every bill, summarized — with plain-English translations</li>
					<li>🗳️ Vote yourself, then see how your representatives measure up</li>
					<li>✉️ Reach your members while a bill can still be changed</li>
				</ul>
			</div>

			<div className='sign-in-page-card'>
				<h2>Welcome back</h2>
				<SignIn />
				<div className='sign-in-page-divider'>
					<span>New to Delegator?</span>
				</div>
				<Link
					to='/register'
					className='sign-in-page-register-link'>
					<button
						type='button'
						className='sign-in-page-secondary'>
						Create an account
					</button>
				</Link>
			</div>
		</div>
	);
};
