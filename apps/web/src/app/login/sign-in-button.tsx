"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";

export function SignInButton() {
  const { pending } = useFormStatus();
  return (
    <button className="login-submit" type="submit" disabled={pending}>
      {pending && <LoaderCircle className="sign-in-spinner" size={16} aria-hidden="true" />}
      {pending ? "Signing in…" : "Sign in"}
    </button>
  );
}
