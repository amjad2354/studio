
"use client";
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Building, LogIn, UserPlus, KeyRound, Loader2 } from 'lucide-react';
import type { UserRole } from '@/types';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const loginSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
  password: z.string().min(6, { message: "Password must be at least 6 characters" }),
});

const signupRequestSchema = z.object({
  displayName: z.string().min(2, { message: "Display name must be at least 2 characters" }),
  email: z.string().email({ message: "Invalid email address" }),
  role: z.enum(['admin', 'distributor'], { required_error: "Role is required" }),
});

const resetPasswordSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type SignupRequestFormValues = z.infer<typeof signupRequestSchema>;
type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export default function LoginPage() {
  const { signIn, sendPasswordResetEmail } = useAuth(); // Removed signUp from here
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("login");

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signupRequestForm = useForm<SignupRequestFormValues>({
    resolver: zodResolver(signupRequestSchema),
    defaultValues: { displayName: "", email: "", role: "distributor" },
  });

  const resetPasswordForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email: "" },
  });

  const onLoginSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      await signIn(data.email, data.password);
      // AuthProvider handles success toast
    } catch (error) {
      // AuthProvider handles error toast
    }
    setIsLoading(false);
  };

  const onSignupRequestSubmit = async (data: SignupRequestFormValues) => {
    setIsLoading(true);
    try {
      // Check if a user with this email already exists in 'users' or 'pendingSignups'
      const usersQuery = query(collection(db, "users"), where("email", "==", data.email));
      const pendingQuery = query(collection(db, "pendingSignups"), where("email", "==", data.email), where("status", "==", "pending"));
      
      const [existingUserSnap, existingPendingSnap] = await Promise.all([
        getDocs(usersQuery),
        getDocs(pendingQuery)
      ]);

      if (!existingUserSnap.empty) {
        toast({ title: "Sign Up Request Failed", description: "An account with this email already exists.", variant: "destructive" });
        setIsLoading(false);
        return;
      }
      if (!existingPendingSnap.empty) {
        toast({ title: "Sign Up Request Failed", description: "A pending sign-up request with this email already exists.", variant: "destructive" });
        setIsLoading(false);
        return;
      }

      await addDoc(collection(db, "pendingSignups"), {
        displayName: data.displayName,
        email: data.email,
        role: data.role as UserRole,
        status: "pending",
        requestedAt: new Date().toISOString(),
      });
      toast({ title: "Sign Up Request Submitted", description: "Your request has been sent for admin approval. You will be notified once it's processed." });
      signupRequestForm.reset();
    } catch (error: any) {
      console.error("Error submitting sign up request:", error);
      toast({ title: "Sign Up Request Failed", description: error.message, variant: "destructive" });
    }
    setIsLoading(false);
  };

  const onResetPasswordSubmit = async (data: ResetPasswordFormValues) => {
    setIsLoading(true);
    try {
      await sendPasswordResetEmail(data.email);
      // AuthProvider handles success toast for password reset email
    } catch (error: any) {
      // AuthProvider handles error toast
    }
    setIsLoading(false);
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-background to-primary/10 p-4">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center">
          <div className="mx-auto bg-primary text-primary-foreground rounded-full p-3 w-fit mb-4">
            <Building size={32} />
          </div>
          <CardTitle className="text-3xl font-headline">StockFlow</CardTitle>
          <CardDescription>Manage your stock and distribution effortlessly.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>
            <TabsContent value="login">
              <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input id="login-email" type="email" placeholder="m@example.com" {...loginForm.register("email")} />
                  {loginForm.formState.errors.email && <p className="text-sm text-destructive">{loginForm.formState.errors.email.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input id="login-password" type="password" {...loginForm.register("password")} />
                  {loginForm.formState.errors.password && <p className="text-sm text-destructive">{loginForm.formState.errors.password.message}</p>}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  <LogIn className="mr-2" /> {isLoading ? 'Logging in...' : 'Login'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={signupRequestForm.handleSubmit(onSignupRequestSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="signup-displayName">Display Name</Label>
                  <Input id="signup-displayName" placeholder="John Doe" {...signupRequestForm.register("displayName")} />
                  {signupRequestForm.formState.errors.displayName && <p className="text-sm text-destructive">{signupRequestForm.formState.errors.displayName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input id="signup-email" type="email" placeholder="m@example.com" {...signupRequestForm.register("email")} />
                  {signupRequestForm.formState.errors.email && <p className="text-sm text-destructive">{signupRequestForm.formState.errors.email.message}</p>}
                </div>
                {/* Password field removed from user signup */}
                <div className="space-y-2">
                  <Label htmlFor="signup-role">Desired Role</Label>
                  <select 
                    id="signup-role" 
                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    {...signupRequestForm.register("role")}
                  >
                    <option value="distributor">Distributor</option>
                    <option value="admin">Admin</option>
                  </select>
                  {signupRequestForm.formState.errors.role && <p className="text-sm text-destructive">{signupRequestForm.formState.errors.role.message}</p>}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  <UserPlus className="mr-2" /> {isLoading ? 'Submitting Request...' : 'Request Sign Up'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="flex flex-col items-center space-y-4">
          <Button variant="link" onClick={() => setActiveTab("resetPassword")} className={activeTab === "resetPassword" ? "hidden" : ""}>
            Forgot Password?
          </Button>
          {activeTab === "resetPassword" && (
             <div className="w-full p-4 border-t">
              <h3 className="text-lg font-semibold mb-2 text-center">Reset Password</h3>
              <form onSubmit={resetPasswordForm.handleSubmit(onResetPasswordSubmit)} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="reset-email">Email</Label>
                  <Input id="reset-email" type="email" placeholder="Enter your email" {...resetPasswordForm.register("email")} />
                  {resetPasswordForm.formState.errors.email && <p className="text-sm text-destructive">{resetPasswordForm.formState.errors.email.message}</p>}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                 <KeyRound className="mr-2" /> {isLoading ? 'Sending...' : 'Send Reset Link'}
                </Button>
                <Button variant="link" onClick={() => setActiveTab("login")} className="w-full">
                  Back to Login
                </Button>
              </form>
            </div>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
