import { AppHeader } from "@/components/app-header";
import localFont from "next/font/local";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import DemoCredentials from "./demo-credentials";
import { SignInButton } from "./sign-in-button";
import "./login.css";

const manrope = localFont({ src: "../fonts/manrope.ttf", weight: "200 800", display: "swap" });

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await auth()) redirect("/jobs");
  const { error } = await searchParams;
  const demoPassword =
    process.env.SHOW_DEMO_CREDENTIALS === "true"
      ? process.env.DEMO_PASSWORD
      : undefined;

  async function authenticate(form: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: form.get("email"),
        password: form.get("password"),
        redirectTo: "/jobs",
      });
    } catch (failure) {
      if (
        failure instanceof AuthError &&
        failure.type === "CredentialsSignin"
      ) {
        redirect("/login?error=credentials");
      }
      throw failure;
    }
  }

  return (
    <>
      <AppHeader />
      <main className={`login ${manrope.className}`}>
        <section className="brand" aria-label="TalentLens">
          <div className="login-intro">
            <p>Review the evidence,<br />then decide.</p>
            <ul>
              <li>Create a job and approve a rubric</li>
              <li>Import resumes and track processing</li>
              <li>Compare candidates and record decisions</li>
            </ul>
          </div>
        </section>
        <section className="login-panel">
          <div className="login-content">
            <h1>Sign in</h1>
            <p className="login-description">Use your work email to open your jobs.</p>
            {demoPassword && <DemoCredentials password={demoPassword} />}
            <form id="login-form" action={authenticate} className="login-form">
              {error === "credentials" && (
                <p role="alert">Check your email and password.</p>
              )}
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  placeholder="you@company.com"
                  autoComplete="username"
                  maxLength={254}
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  maxLength={256}
                  required
                />
              </label>
              <SignInButton />
            </form>
          </div>
        </section>
      </main>
    </>
  );
}
