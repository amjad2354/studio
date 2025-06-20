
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
  signUp: (email: string, pass: string, displayName: string, role: UserRole) => Promise<void>;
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
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          setCurrentUser({ uid: user.uid, ...userDocSnap.data() } as UserProfile);
        } else {
          // This case might happen if a user exists in Auth but their Firestore document was deleted,
          // or if sign-up was interrupted.
          setCurrentUser({ uid: user.uid, email: user.email, displayName: user.displayName, role: null });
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
      toast({ title: "Login Failed", description: error.message, variant: "destructive" });
      throw error;
    }
  };

  const signUp = async (email: string, pass: string, displayName: string, role: UserRole) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const user = userCredential.user;

      // Explicitly define the data to be stored in Firestore for the user's profile
      const userProfileData: Omit<UserProfile, 'uid' | 'photoURL' | 'password'> & { photoURL?: string | null } = {
        email: user.email,
        displayName: displayName,
        role: role,
        // Initialize distributor-specific fields if the role is distributor
        ...(role === 'distributor' && {
          assignedStoreId: null,
          assignedStoreName: '',
          assignedAreaIds: [],
          assignedAreaNames: [],
        }),
        // Admin role currently doesn't have extra fields initialized here, but could be added
      };

      await setDoc(doc(db, "users", user.uid), userProfileData);
      
      // Set current user in local state, ensuring consistency with Firestore document
      setCurrentUser({
        uid: user.uid,
        email: userProfileData.email,
        displayName: userProfileData.displayName,
        role: userProfileData.role,
        assignedStoreId: role === 'distributor' ? userProfileData.assignedStoreId : undefined,
        assignedStoreName: role === 'distributor' ? userProfileData.assignedStoreName : undefined,
        assignedAreaIds: role === 'distributor' ? userProfileData.assignedAreaIds : undefined,
        assignedAreaNames: role === 'distributor' ? userProfileData.assignedAreaNames : undefined,
      });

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
    } catch (error: any)
{
      console.error("Error sending password reset email:", error);
      toast({ title: "Password Reset Failed", description: error.message, variant: "destructive" });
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

