
"use client";

import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { User, onAuthStateChanged, signOut as firebaseSignOut, signInWithEmailAndPassword, sendPasswordResetEmail as firebaseSendPasswordResetEmail, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import type { UserProfile, UserRole } from '@/types';
import { useToast } from '@/hooks/use-toast';

export interface AuthContextType {
  currentUser: UserProfile | null;
  loading: boolean;
  signIn: (email: string, pass: string) => Promise<void>;
  signUp: (email: string, pass: string, displayName: string, role: UserRole, assignedStoreId?: string | null, assignedStoreName?: string) => Promise<void>;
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
              assignedStoreId: firestoreData.assignedStoreId || null,
              assignedStoreName: firestoreData.assignedStoreName || '',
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
              assignedStoreId: null,
              assignedStoreName: '',
              assignedAreaIds: [],
              assignedAreaNames: [],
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
              assignedStoreId: null,
              assignedStoreName: '',
              assignedAreaIds: [],
              assignedAreaNames: [],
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
      console.error("Error signing in:", error);
      let errorMessage = "An unknown error occurred during login.";
      switch (error.code) {
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          errorMessage = "Invalid email or password. Please check your credentials and try again.";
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
      toast({ title: "Login Failed", description: errorMessage, variant: "destructive" });
      throw error;
    }
  };

  const signUp = async (email: string, pass: string, displayName: string, role: UserRole, assignedStoreId?: string | null, assignedStoreName?: string) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const user = userCredential.user;

      const profileDataForFirestore: Omit<UserProfile, 'uid' | 'password'> = {
        email: user.email,
        displayName: displayName,
        role: role,
        photoURL: user.photoURL || null,
        assignedStoreId: role === 'order booker' ? (assignedStoreId || null) : undefined,
        assignedStoreName: role === 'order booker' ? (assignedStoreName || '') : undefined,
        assignedAreaIds: role === 'order booker' ? [] : undefined,
        assignedAreaNames: role === 'order booker' ? [] : undefined,
      };
      
      // Remove undefined fields before saving to Firestore
      Object.keys(profileDataForFirestore).forEach(key => {
        if ((profileDataForFirestore as any)[key] === undefined) {
          delete (profileDataForFirestore as any)[key];
        }
      });


      await setDoc(doc(db, "users", user.uid), profileDataForFirestore);
      
      const fullUserProfile: UserProfile = {
        uid: user.uid,
        email: profileDataForFirestore.email,
        displayName: profileDataForFirestore.displayName,
        role: profileDataForFirestore.role,
        photoURL: profileDataForFirestore.photoURL,
        assignedStoreId: profileDataForFirestore.assignedStoreId ?? null,
        assignedStoreName: profileDataForFirestore.assignedStoreName ?? '',
        assignedAreaIds: profileDataForFirestore.assignedAreaIds ?? [],
        assignedAreaNames: profileDataForFirestore.assignedAreaNames ?? [],
      };
      setCurrentUser(fullUserProfile);

      toast({ title: "Sign Up Successful", description: "Welcome to StockFlow!" });
    } catch (error: any) {
      console.error("Error signing up:", error);
      toast({ title: "Sign Up Failed", description: error.message, variant: "destructive" });
      throw error;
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
      throw error;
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
      throw error;
    }
  };

  const value = {
    currentUser,
    loading,
    signIn,
    signUp,
    signOut,
    sendPasswordResetEmail,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
};
