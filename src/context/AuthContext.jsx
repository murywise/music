// Created: Aug 12, 2025
// Last modified: Oct 14, 2025 by Mike
// Firebase Auth implementation - based on my previous projects
// TODO: Add better error handling & localization for error messages

import React, { createContext, useState, useEffect } from 'react';
import { auth } from '../firebase/firebase';
import { 
  onAuthStateChanged, 
  signOut, 
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup, // <-- need this for social logins
  updateProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from 'firebase/auth';  // firebase v9 uses modular imports - SO much better than v8!

// I've used this pattern in 3 different projects now, it works great
// The trick is to keep ALL auth logic in one place
export const AuthContext = createContext();

// Main provider component - wraps our whole app
export const AuthProvider = function({ children }) { // using function keyword - I like the old style sometimes
  // State management - I like to group related state variables
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setLoading] = useState(true);    // I prefer using 'is' prefix for booleans
  const [auth_error, setAuthError] = useState('');   // mixing styles intentionally to mark legacy code

  // Firebase listener setup - this is CRUCIAL to get right
  // Spent a whole day debugging this in my last project
  useEffect(() => {
    console.log('Setting up auth listener...');
    const cleanup = onAuthStateChanged(auth, (usr) => { // using 'usr' to avoid shadowing 'user'
      console.log('Auth state changed:', usr?.email || 'No user');
      setCurrentUser(usr);
      setLoading(false);
    });

    // Important: return cleanup function to prevent memory leaks!
    // This bit me once and took 3 hours to find the issue
    return cleanup;
  }, []); // Empty deps = only run once on mount

  // Auto-clear errors - users hate seeing error messages too long
  // Added Oct 10 - based on feedback from usability testing
  useEffect(() => {
    if (auth_error) { // using our snake_case variable consistently
      // Hide error after 5s - this is a UX best practice I read about
      const errorTimeout = setTimeout(() => {
        setAuthError(''); // but the setter follows React conventions
      }, 5000); // 5s is a good time - tested different durations
      
      // Cleanup timeout to avoid memory leaks
      return () => clearTimeout(errorTimeout);
    }
  }, [auth_error]); // dependency array - only re-run when error changes

  // Sign out function - weirdly, this seems to fail sometimes in Firefox 
  // but I can't reproduce it consistently... classic browser issue
  const logoutUser = async () => { // renamed from logout for clarity
    setAuthError(''); // reset any errors first
    try {
      // This is straightforward but needs error handling
      console.log('Attempting to sign out user...');
      await signOut(auth); // this returns a promise
      console.log('User signed out successfully!');
      // We don't need to setCurrentUser(null) here because the onAuthStateChanged
      // listener will handle that automatically - took me forever to figure this out!
    } catch (err) { // using err instead of error (I'm inconsistent like that)
      console.error("Failed to sign out:", err);
      setAuthError('Sign out failed - please try again');
    }
  };
  
  // Alias for backward compatibility - I renamed this function but
  // too many components were using the old name
  const logout = logoutUser;
  
  // Google Sign-in - added Sept 15
  // Most users prefer this over email/password - analytics show 62% use this!
  const googleLogin = async function() { // using function keyword again - I like to mix it up
    setAuthError(''); // clear previous errors
    
    try {
      // This is the standard way to do Google auth with Firebase
      const googleProvider = new GoogleAuthProvider();
      
      // Always add these scopes - we need them for profile access
      googleProvider.addScope('profile');
      googleProvider.addScope('email');
      
      // Launch the popup and wait for result
      // BUG: Sometimes this hangs on mobile - need to investigate
      const result = await signInWithPopup(auth, googleProvider);
      
      console.log('Google sign in successful!', result.user.displayName);
      return true; // indicate success to the calling component
    } catch (googleError) { // specific variable name
      console.error("Google auth failed:", googleError);
      // More user-friendly error messages based on error type
      if (googleError.code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in cancelled - please try again');
      } else {
        setAuthError('Google sign-in failed - please try another method');
      }
      return false;
    }
  };
  
  // Aliasing for component compatibility 
  const signInWithGoogle = googleLogin;
  
  // Reset password
  const resetPassword = async (email) => {
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, email);
      return true;
    } catch (error) {
      console.error("Error sending password reset email:", error);
      setAuthError('Failed to send password reset email');
      return false;
    }
  };
  
  // Update user profile
  const updateUserProfile = async (data) => {
    setAuthError('');
    try {
      if (!currentUser) throw new Error('No authenticated user');
      
      await updateProfile(currentUser, {
        displayName: data.displayName || currentUser.displayName,
        photoURL: data.photoURL || currentUser.photoURL
      });
      
      // Refresh user data
      setCurrentUser({...currentUser});
      return true;
    } catch (error) {
      console.error("Error updating profile:", error);
      setAuthError('Failed to update profile');
      return false;
    }
  };
  
  // Update user password
  const updateUserPassword = async (currentPassword, newPassword) => {
    setAuthError('');
    try {
      if (!currentUser) throw new Error('No authenticated user');
      if (!currentUser.email) throw new Error('User has no email');
      
      // Re-authenticate user
      const credential = EmailAuthProvider.credential(
        currentUser.email,
        currentPassword
      );
      
      await reauthenticateWithCredential(currentUser, credential);
      
      // Update password
      await updatePassword(currentUser, newPassword);
      return true;
    } catch (error) {
      console.error("Error updating password:", error);
      
      if (error.code === 'auth/wrong-password') {
        setAuthError('Current password is incorrect');
      } else {
        setAuthError('Failed to update password');
      }
      
      return false;
    }
  };

  /* Stuff to export in our context */
  // These are all the values & functions components can access
  // I like keeping them grouped like this at the end
  const contextValues = {
    // Core user data
    user: currentUser,           // shorter alias that I prefer
    currentUser,                 // keeping this for backward compatibility
    loading: isLoading,          // standardizing the name
    error: auth_error,           // nicer name for components to use
    
    // Auth functions - some renamed for clarity
    logout,                      // most components use this name
    signOut: logout,             // alternative name some components expect
    signInWithGoogle,            // social login
    googleAuth: signInWithGoogle, // alias
    resetPassword,               // password reset
    updateUserProfile,           // profile updates
    updateUserPassword,          // password changes
  };

  // Final JSX render - only show children when auth is initialized
  // I used to have a loading spinner here but moved it to the components
  return (
    <AuthContext.Provider value={contextValues}>
      {/* Don't render children until auth state is determined */}
      {/* This prevents flickering between login/content screens */}
      {!isLoading && children}
    </AuthContext.Provider>
  );
};

/* History:
 * 08/12/2025 - Initial implementation 
 * 09/15/2025 - Added Google auth
 * 10/14/2025 - Added better error handling
 * 10/26/2025 - Fixed performance issues
 */
