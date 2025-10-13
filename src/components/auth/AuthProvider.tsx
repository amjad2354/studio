

"use client";

import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { User, onAuthStateChanged, signOut as firebaseSignOut, signInWithEmailAndPassword, sendPasswordResetEmail as firebaseSendPasswordResetEmail, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { auth, db, firebaseConfig } from '@/lib/firebase';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import type { UserProfile, UserRole } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { initializeApp, deleteApp } from 'firebase/app';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { toTitleCase } from '@/lib/utils';

export interface CreateUserOptions {
  email: string;
  password: string;
  displayName: string;
  role: UserRole;
  assignedStoreIds?: string[];
  assignedStoreNames?: string[];
  assignedCompanyIds?: string[];
  assignedCompanyNames?: string[];
  assignedAreaIds?: string[];
  assignedAreaNames?: string[];
}

export interface AuthContextType {
  currentUser: UserProfile | null;
  loading: boolean;
  signIn: (email: string, pass: string) => Promise<void>;
  approveUser: (
    email: string, 
    pass: string, 
    displayName: string, 
    role: UserRole, 
    pendingSignupId: string, 
    assignedStoreIds?: string[], 
    assignedStoreNames?: string[],
    assignedCompanyIds?: string[],
    assignedCompanyNames?: string[]
  ) => Promise<boolean>;
  createUser: (options: CreateUserOptions) => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (user) {
        const userDocRef = doc(db, 'users', user.uid);
        try {
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const firestoreData = userDocSnap.data();
            const profile: UserProfile = {
              uid: user.uid,
              email: firestoreData.email || user.email,
              displayName: firestoreData.displayName || user.displayName,
              photoURL: firestoreData.photoURL || user.photoURL || null,
              role: firestoreData.role || null,
              assignedStoreIds: firestoreData.assignedStoreIds || [],
              assignedStoreNames: firestoreData.assignedStoreNames || [],
              assignedCompanyIds: firestoreData.assignedCompanyIds || [],
              assignedCompanyNames: firestoreData.assignedCompanyNames || [],
              assignedAreaIds: firestoreData.assignedAreaIds || [],
              assignedAreaNames: firestoreData.assignedAreaNames || [],
            };
            setCurrentUser(profile);
          } else {
            setCurrentUser({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
              role: null,
            });
          }
        } catch (error) {
            console.error("Error fetching user document from Firestore:", error);
             setCurrentUser({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
              role: null,
            });
        }
      } else {
        setCurrentUser(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const signIn = async (email: string, pass: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      toast({ title: "Login Successful", description: "Welcome back!" });
    } catch (error: any) {
      let errorMessage = "An unknown error occurred during login.";
      let logError = true;

      switch (error.code) {
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          errorMessage = "Invalid email or password. Please check your credentials and try again.";
          logError = false; // This is a common user error, not a system crash.
          break;
        case 'auth/invalid-email':
          errorMessage = "The email address you entered is not valid.";
          break;
        case 'auth/user-disabled':
          errorMessage = "This user account has been disabled.";
          break;
        default:
          errorMessage = "Login failed. Please try again later.";
      }
      
      if (logError) {
          console.error("Error signing in:", error);
      }

      toast({ title: "Login Failed", description: errorMessage, variant: "destructive" });
    }
  };

  const approveUser = async (
    email: string, 
    pass: string, 
    displayName: string, 
    role: UserRole, 
    pendingSignupId: string, 
    assignedStoreIds: string[] = [], 
    assignedStoreNames: string[] = [],
    assignedCompanyIds: string[] = [],
    assignedCompanyNames: string[] = []
  ): Promise<boolean> => {
    const tempAppName = `user-creation-${Date.now()}`;
    const tempApp = initializeApp(firebaseConfig, tempAppName);
    const tempAuth = getAuth(tempApp);

    try {
        const userCredential = await createUserWithEmailAndPassword(tempAuth, email, pass);
        const user = userCredential.user;

        const profileDataForFirestore: Partial<UserProfile> = {
            email: user.email,
            displayName: toTitleCase(displayName),
            role: role,
            photoURL: user.photoURL || null,
            assignedStoreIds: [],
            assignedStoreNames: [],
            assignedCompanyIds: [],
            assignedCompanyNames: [],
            assignedAreaIds: [],
            assignedAreaNames: [],
        };
        
        if (role === 'tso' || role === 'admin' || role === 'wm') {
            profileDataForFirestore.assignedStoreIds = assignedStoreIds;
            profileDataForFirestore.assignedStoreNames = assignedStoreNames;
        }
        if (role === 'tso') {
             profileDataForFirestore.assignedCompanyIds = assignedCompanyIds;
             profileDataForFirestore.assignedCompanyNames = assignedCompanyNames;
        }
        
        await setDoc(doc(db, "users", user.uid), profileDataForFirestore);
        await deleteDoc(doc(db, "pendingSignups", pendingSignupId));

        toast({ title: "User Approved", description: `${displayName} can now log in.` });
        return true;
    } catch (error: any) {
        console.error("Error approving user:", error);
        let errorMessage = "Could not approve user.";
        if (error.code === 'auth/email-already-in-use') {
            errorMessage = "This email is already registered as an active user. You may need to delete the pending request if the user already exists.";
        } else if (error.code === 'auth/weak-password') {
            errorMessage = "The temporary password is too weak. It must be at least 6 characters long.";
        }
        toast({ title: "Approval Failed", description: errorMessage, variant: "destructive", duration: 7000 });
        return false;
    } finally {
        await deleteApp(tempApp);
    }
  };

  const createUser = async (options: CreateUserOptions): Promise<boolean> => {
    const { email, password, displayName, role, assignedStoreIds, assignedStoreNames, assignedCompanyIds, assignedCompanyNames, assignedAreaIds, assignedAreaNames } = options;
    const tempAppName = `admin-user-creation-${Date.now()}`;
    const tempApp = initializeApp(firebaseConfig, tempAppName);
    const tempAuth = getAuth(tempApp);

    try {
        const userCredential = await createUserWithEmailAndPassword(tempAuth, email, password);
        const user = userCredential.user;

        const profileDataForFirestore: Omit<UserProfile, 'uid'> = {
            email: user.email!,
            displayName: toTitleCase(displayName),
            role: role,
            photoURL: user.photoURL || null,
            assignedStoreIds: (role === 'tso' || role === 'admin' || role === 'wm') ? (assignedStoreIds || []) : [],
            assignedStoreNames: (role === 'tso' || role === 'admin' || role === 'wm') ? (assignedStoreNames || []) : [],
            assignedCompanyIds: (role === 'tso') ? (assignedCompanyIds || []) : [],
            assignedCompanyNames: (role === 'tso') ? (assignedCompanyNames || []) : [],
            assignedAreaIds: role === 'tso' ? (assignedAreaIds || []) : [],
            assignedAreaNames: role === 'tso' ? (assignedAreaNames || []) : [],
        };
        
        await setDoc(doc(db, "users", user.uid), profileDataForFirestore);

        toast({ title: "User Created", description: `${displayName} has been created successfully and can now log in.` });
        return true;
    } catch (error: any) {
        console.error("Error creating user:", error);
        let errorMessage = "Could not create user.";
        if (error.code === 'auth/email-already-in-use') {
            errorMessage = "This email is already in use by an existing account.";
        } else if (error.code === 'auth/weak-password') {
            errorMessage = "The password is too weak. It must be at least 6 characters long.";
        }
        toast({ title: "Creation Failed", description: errorMessage, variant: "destructive" });
        return false;
    } finally {
        await deleteApp(tempApp);
    }
  };


  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      setCurrentUser(null);
      toast({ title: "Signed Out", description: "You have been successfully signed out." });
    } catch (error: any) {
      console.error("Error signing out:", error);
      toast({ title: "Sign Out Failed", description: error.message, variant: "destructive" });
    }
  };

  const sendPasswordResetEmail = async (email: string) => {
    try {
      await firebaseSendPasswordResetEmail(auth, email);
      toast({ title: "Password Reset Email Sent", description: "Check your inbox for instructions." });
    } catch (error: any) {
      console.error("Error sending password reset email:", error);
      let errorMessage = "An unknown error occurred.";
       switch (error.code) {
        case 'auth/user-not-found':
          errorMessage = "No user found with this email address.";
          break;
        case 'auth/invalid-email':
          errorMessage = "The email address you entered is not valid.";
          break;
        default:
          errorMessage = "Could not send password reset email. Please try again later.";
      }
      toast({ title: "Password Reset Failed", description: errorMessage, variant: "destructive" });
    }
  };

  const value = {
    currentUser,
    loading,
    signIn,
    approveUser,
    createUser,
    signOut,
    sendPasswordResetEmail,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
};
