import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth } from '../../../shared/services/firebase';

/**
 * Initiates Google Sign-In popup and returns the authenticated user's email.
 * Throws on failure (caller is responsible for error handling / UX feedback).
 */
export const googleSignIn = async (): Promise<string | null> => {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user.email;
};
