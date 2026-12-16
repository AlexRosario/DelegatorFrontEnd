import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './providers/AuthProvider';
import { ScreenProvider } from './providers/ScreenProvider';
import { SignInPage } from './auth-components/SignInPage';
import { Register } from './auth-components/Register';
import { ForgotPassword } from './auth-components/ForgotPassword';
import App from './App';
import { Feed } from './components/FeedComponents/Feed';
import { WhatsMoving } from './components/WhatsMoving/WhatsMoving';
import { Toaster } from 'react-hot-toast';
import { PrototypeBanner } from './components/PrototypeBanner';
import { LegalPage } from './components/LegalPage';
import { SiteFooter } from './components/SiteFooter';
import privacySource from './content/privacy.md?raw';
import termsSource from './content/terms.md?raw';
import { initTheme } from './theme';

initTheme();

// Bump when the matching doc changes.
const PRIVACY_UPDATED = 'December 14, 2026';
const TERMS_UPDATED = 'December 7, 2026';

ReactDOM.createRoot(document.getElementById('root')!).render(
	<React.StrictMode>
		<Toaster />
		<PrototypeBanner />
		<AuthProvider>
			<ScreenProvider>
				<BrowserRouter>
					<Routes>
						<Route
							path='/'
							element={<WhatsMoving />}
						/>
						<Route
							path='/feed'
							element={<Feed />}
						/>
						<Route
							path='/bills'
							element={<App />}
						/>
						<Route
							path='/register'
							element={<Register />}
						/>
						<Route
							path='/sign-in'
							element={<SignInPage />}
						/>
						{/* The sign-in page used to live at /home; keep old links and bookmarks working. */}
						<Route
							path='/home'
							element={
								<Navigate
									to='/sign-in'
									replace
								/>
							}
						/>
						<Route
							path='/forgot-password'
							element={<ForgotPassword />}
						/>
						<Route
							path='/privacy'
							element={
								<LegalPage
									title='Privacy Policy'
									source={privacySource}
									updated={PRIVACY_UPDATED}
								/>
							}
						/>
						<Route
							path='/terms'
							element={
								<LegalPage
									title='Terms of Service'
									source={termsSource}
									updated={TERMS_UPDATED}
								/>
							}
						/>
						<Route
							path='*'
							element={<div>Not Found</div>}
						/>
					</Routes>
					<SiteFooter />
				</BrowserRouter>
			</ScreenProvider>
		</AuthProvider>
	</React.StrictMode>
);
