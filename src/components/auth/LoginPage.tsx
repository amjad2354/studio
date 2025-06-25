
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { addDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';


const loginSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
  password: z.string().min(1, { message: "Password is required" }),
});

const signupSchema = z.object({
  displayName: z.string().min(2, { message: "Display name must be at least 2 characters" }),
  email: z.string().email({ message: "Invalid email address" }),
  password: z.string().min(6, { message: "Password must be at least 6 characters" }),
  role: z.enum(['admin', 'order booker'], { required_error: "Role is required" }),
});

const resetPasswordSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type SignupFormValues = z.infer<typeof signupSchema>;
type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export default function LoginPage() {
  const { signIn, sendPasswordResetEmail } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("login");

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signupForm = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { displayName: "", email: "", password: "", role: "order booker" },
  });

  const resetPasswordForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email: "" },
  });

  const onLoginSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    await signIn(data.email, data.password);
    setIsLoading(false);
  };

  const onSignupSubmit = async (data: SignupFormValues) => {
    setIsLoading(true);
    try {
        const userQuery = query(collection(db, "users"), where("email", "==", data.email));
        const pendingQuery = query(collection(db, "pendingSignups"), where("email", "==", data.email), where("status", "==", "pending"));

        const userSnap = await getDocs(userQuery);
        const pendingSnap = await getDocs(pendingQuery);

        if (!userSnap.empty) {
            toast({ title: "Sign Up Failed", description: "An account with this email already exists.", variant: "destructive" });
            setIsLoading(false);
            return;
        }

        if (!pendingSnap.empty) {
            toast({ title: "Request Pending", description: "A sign-up request for this email is already pending approval.", variant: "destructive" });
            setIsLoading(false);
            return;
        }
        
        // Add to pendingSignups collection instead of creating a user directly
        await addDoc(collection(db, "pendingSignups"), {
            displayName: data.displayName,
            email: data.email,
            role: data.role,
            // We DO NOT save the password. The admin will set a temporary one.
            requestedAt: new Date().toISOString(),
            status: 'pending'
        });
        
        toast({ title: "Request Sent", description: "Your sign-up request has been sent for admin approval. You will be notified once it is reviewed." });
        setActiveTab("login"); // Switch back to login
        signupForm.reset();

    } catch (error: any) {
        console.error("Error creating signup request:", error);
        toast({ title: "Sign Up Failed", description: "Could not send sign-up request. Please try again.", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const onResetPasswordSubmit = async (data: ResetPasswordFormValues) => {
    setIsLoading(true);
    await sendPasswordResetEmail(data.email);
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
          <CardDescription>Manage your stock and orders effortlessly.</CardDescription>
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
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2" />}
                  {isLoading ? 'Logging in...' : 'Login'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={signupForm.handleSubmit(onSignupSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="signup-displayName">Display Name</Label>
                  <Input id="signup-displayName" placeholder="John Doe" {...signupForm.register("displayName")} />
                  {signupForm.formState.errors.displayName && <p className="text-sm text-destructive">{signupForm.formState.errors.displayName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input id="signup-email" type="email" placeholder="m@example.com" {...signupForm.register("email")} />
                  {signupForm.formState.errors.email && <p className="text-sm text-destructive">{signupForm.formState.errors.email.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input id="signup-password" type="password" {...signupForm.register("password")} />
                  {signupForm.formState.errors.password && <p className="text-sm text-destructive">{signupForm.formState.errors.password.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-role">Desired Role</Label>
                  <Select
                    defaultValue="order booker"
                    onValueChange={(value) => signupForm.setValue("role", value as 'admin' | 'order booker')}
                  >
                    <SelectTrigger id="signup-role">
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="order booker">Order Booker</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                  {signupForm.formState.errors.role && <p className="text-sm text-destructive">{signupForm.formState.errors.role.message}</p>}
                </div>
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2" />}
                  {isLoading ? 'Sending Request...' : 'Request Sign Up'}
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
                 {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2" />}
                 {isLoading ? 'Sending...' : 'Send Reset Link'}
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
