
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
        try {
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const firestoreData = userDocSnap.data();
            // Explicitly map fields to ensure UserProfile structure and handle missing fields
            const profile: UserProfile = {
              uid: user.uid,
              email: firestoreData.email || user.email, // Fallback to auth email
              displayName: firestoreData.displayName || user.displayName, // Fallback to auth displayName
              photoURL: firestoreData.photoURL || user.photoURL || null,
              role: firestoreData.role || null, // Default to null if role is missing/falsy
              assignedStoreId: firestoreData.assignedStoreId || null,
              assignedStoreName: firestoreData.assignedStoreName || '',
              assignedAreaIds: firestoreData.assignedAreaIds || [],
              assignedAreaNames: firestoreData.assignedAreaNames || [],
              // Explicitly do not include 'password' here as it's not part of the active user profile object
            };
            setCurrentUser(profile);
          } else {
            // User exists in Auth, but no Firestore document.
            // This could be due to a failed/interrupted signUp or a deleted doc.
            setCurrentUser({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
              role: null, // Explicitly set role to null
              assignedStoreId: null,
              assignedStoreName: '',
              assignedAreaIds: [],
              assignedAreaNames: [],
            });
          }
        } catch (error) {
            console.error("Error fetching user document from Firestore:", error);
            // Fallback to auth data if Firestore read fails, role will be null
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
      toast({ title: "Login Failed", description: error.message, variant: "destructive" });
      throw error;
    }
  };

  const signUp = async (email: string, pass: string, displayName: string, role: UserRole) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const user = userCredential.user;

      // Data to be stored in Firestore for the user's profile
      // Explicitly construct the object matching UserProfile structure (excluding uid for setDoc)
      const profileDataForFirestore: Omit<UserProfile, 'uid' | 'password'> = {
        email: user.email,
        displayName: displayName,
        role: role,
        photoURL: user.photoURL || null,
        // Initialize distributor-specific fields if the role is distributor
        assignedStoreId: role === 'distributor' ? null : undefined,
        assignedStoreName: role === 'distributor' ? '' : undefined,
        assignedAreaIds: role === 'distributor' ? [] : undefined,
        assignedAreaNames: role === 'distributor' ? [] : undefined,
      };

      await setDoc(doc(db, "users", user.uid), profileDataForFirestore);
      
      // Set current user in local state, ensuring consistency with Firestore document
      // Construct the full UserProfile object including the uid
      const fullUserProfile: UserProfile = {
        uid: user.uid,
        ...profileDataForFirestore,
        // Ensure all optional fields have a defined value (null or default) if not set by role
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
