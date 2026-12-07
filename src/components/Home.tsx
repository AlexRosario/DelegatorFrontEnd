import { Link } from 'react-router-dom';
import { SignIn } from '../auth-components/SignIn';
// main-logo.png trimmed to the art, so it lines up with the text's left edge and the quote sits right under it.
import mainLogo from '../assets/main-logo-cropped.png';

export const Home = () => {
	return (
		<div className='home'>
			<div className='home-hero'>
				<Link
					to='/'
					className='home-logo-link'>
					{/* The logo's shape masks a red-to-blue gradient (see .home-logo). */}
					<span
						role='img'
						aria-label='Delegator'
						className='home-logo'
						style={{ WebkitMaskImage: `url(${mainLogo})`, maskImage: `url(${mainLogo})` }}
					/>
				</Link>
				<p className='home-tagline'>
					"...let us never forget that government is ourselves and not an alien power over us. The ultimate rulers of
					our democracy are not a President and Senators and Congressmen and Government officials but the voters of this
					country." <br></br>
					<b>-Franklin D. Roosevelt</b>
				</p>
				<ul className='home-features'>
					<li>📜 Every bill, summarized — with plain-English translations</li>
					<li>🗳️ Vote yourself, then see how your representatives measure up</li>
					<li>✉️ Reach your members while a bill can still be changed</li>
				</ul>
			</div>

			<div className='home-card'>
				<h2>Welcome back</h2>
				<SignIn />
				<div className='home-divider'>
					<span>New to Delegator?</span>
				</div>
				<Link
					to='/Register'
					className='home-register-link'>
					<button
						type='button'
						className='home-secondary'>
						Create an account
					</button>
				</Link>
			</div>
		</div>
	);
};
