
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
import { LogIn, UserPlus, KeyRound, Loader2, ArrowRight } from 'lucide-react';
import type { UserRole } from '@/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { cn } from '@/lib/utils';


const loginSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
  password: z.string().min(1, { message: "Password is required" }),
});

const signupSchema = z.object({
  displayName: z.string().min(2, { message: "Display name must be at least 2 characters" }),
  email: z.string().email({ message: "Invalid email address" }),
  role: z.enum(['admin', 'tso'], { required_error: "Role is required" }),
});

const resetPasswordSchema = z.object({
  email: z.string().email({ message: "Invalid email address" }),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type SignupFormValues = z.infer<typeof signupSchema>;
type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

const DatabaseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3" stroke="hsl(var(--primary))"></ellipse>
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" stroke="hsl(var(--accent))"></path>
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" stroke="hsl(var(--accent))"></path>
    </svg>
);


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
    defaultValues: { displayName: "", email: "", role: "tso" },
  });

  const resetPasswordForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email: "" },
  });

  const onLoginSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    await signIn(data.email, data.password).catch(() => {
        // Catch the error to prevent unhandled promise rejection, toast is shown in AuthProvider
    });
    setIsLoading(false);
  };

  const onSignupSubmit = async (data: SignupFormValues) => {
    setIsLoading(true);
    try {
      await addDoc(collection(db, "pendingSignups"), {
          displayName: data.displayName,
          email: data.email,
          role: data.role,
          requestedAt: new Date().toISOString(),
          status: 'pending'
      });
      
      toast({ title: "Request Sent", description: "Your sign-up request has been sent for admin approval. You will be notified once it is reviewed." });
      setActiveTab("login");
      signupForm.reset();

    } catch (error: any) {
        console.error("Error creating signup request:", error);
        toast({ title: "Sign Up Failed", description: `Could not send sign-up request. Please ensure you have permission.`, variant: "destructive" });
    }
    setIsLoading(false);
  };

  const onResetPasswordSubmit = async (data: ResetPasswordFormValues) => {
    setIsLoading(true);
    await sendPasswordResetEmail(data.email);
    setIsLoading(false);
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-background p-4">
      <Card className="w-full max-w-md shadow-2xl rounded-2xl">
        <CardHeader className="text-center items-center pt-8">
           <div className="p-4 rounded-lg shadow-neumorphic-out w-fit mb-4 flex items-center gap-3">
            <DatabaseIcon />
            <CardTitle className="text-xl font-bold text-foreground">KM Company Private Limited (Registered)</CardTitle>
          </div>
          <CardDescription className="text-muted-foreground pt-1">Manage your stock and orders effortlessly.</CardDescription>
        </CardHeader>
        <CardContent className="px-6 sm:px-8 pb-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6 bg-muted rounded-xl p-1">
              <TabsTrigger value="login" className="rounded-lg text-muted-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-md">Login</TabsTrigger>
              <TabsTrigger value="signup" className="rounded-lg text-muted-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-md">Sign Up</TabsTrigger>
            </TabsList>
            <TabsContent value="login">
              <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email" className="text-muted-foreground">Email</Label>
                  <Input id="login-email" type="email" placeholder="m@example.com" {...loginForm.register("email")} className="bg-muted border-0 focus-visible:ring-offset-0 focus-visible:ring-2" />
                  {loginForm.formState.errors.email && <p className="text-sm text-destructive">{loginForm.formState.errors.email.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input id="login-password" type="password" {...loginForm.register("password")} className="bg-muted border-0 focus-visible:ring-offset-0 focus-visible:ring-2" />
                  {loginForm.formState.errors.password && <p className="text-sm text-destructive">{loginForm.formState.errors.password.message}</p>}
                </div>
                <Button type="submit" size="lg" className="w-full mt-6 shadow-lg shadow-primary/30" disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2" />}
                  {isLoading ? 'Logging in...' : 'Login'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={signupForm.handleSubmit(onSignupSubmit)} className="space-y-4">
                 <div className="space-y-2">
                  <Label htmlFor="signup-displayName">Display Name</Label>
                  <Input id="signup-displayName" placeholder="John Doe" {...signupForm.register("displayName")} className="bg-muted border-0 focus-visible:ring-offset-0 focus-visible:ring-2"/>
                  {signupForm.formState.errors.displayName && <p className="text-sm text-destructive">{signupForm.formState.errors.displayName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input id="signup-email" type="email" placeholder="m@example.com" {...signupForm.register("email")} className="bg-muted border-0 focus-visible:ring-offset-0 focus-visible:ring-2"/>
                  {signupForm.formState.errors.email && <p className="text-sm text-destructive">{signupForm.formState.errors.email.message}</p>}
                </div>
                 <div className="space-y-2">
                  <Label htmlFor="signup-role">Desired Role</Label>
                  <Select
                    defaultValue="tso"
                    onValueChange={(value) => signupForm.setValue("role", value as 'admin' | 'tso')}
                  >
                    <SelectTrigger id="signup-role" className="bg-muted border-0 focus:ring-2 focus:ring-offset-0">
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tso">TSO (Territory Sales Officer)</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                  {signupForm.formState.errors.role && <p className="text-sm text-destructive">{signupForm.formState.errors.role.message}</p>}
                </div>
                <Button type="submit" size="lg" className="w-full mt-6 shadow-lg shadow-primary/30" disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2" />}
                  {isLoading ? 'Sending Request...' : 'Request Sign Up'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="flex flex-col items-center space-y-2 pb-8">
           <Button variant="link" onClick={() => setActiveTab("resetPassword")} className={cn("text-primary/80 font-semibold", activeTab === "resetPassword" ? "hidden" : "")}>
            Forgot Password?
          </Button>
          {activeTab === "resetPassword" && (
             <div className="w-full px-6 sm:px-8">
              <h3 className="text-lg font-semibold mb-2 text-center text-foreground">Reset Password</h3>
              <form onSubmit={resetPasswordForm.handleSubmit(onResetPasswordSubmit)} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="reset-email">Email</Label>
                  <Input id="reset-email" type="email" placeholder="Enter your email" {...resetPasswordForm.register("email")} className="bg-muted border-0 focus-visible:ring-offset-0 focus-visible:ring-2" />
                  {resetPasswordForm.formState.errors.email && <p className="text-sm text-destructive">{resetPasswordForm.formState.errors.email.message}</p>}
                </div>
                <Button type="submit" size="lg" className="w-full shadow-lg shadow-primary/30" disabled={isLoading}>
                 {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2" />}
                 {isLoading ? 'Sending...' : 'Send Reset Link'}
                </Button>
                <Button variant="link" onClick={() => setActiveTab("login")} className="w-full text-primary/80 font-semibold">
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
