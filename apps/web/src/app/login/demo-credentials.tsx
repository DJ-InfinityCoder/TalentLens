"use client";

import { useState } from "react";

export default function DemoCredentials({ password }: { password: string }) {
  const [status, setStatus] = useState("");
  const email = "demo@talentlens.example";

  function fillCredentials() {
    const form = document.getElementById("login-form");
    if (!(form instanceof HTMLFormElement)) return;
    const emailField = form.elements.namedItem("email");
    const passwordField = form.elements.namedItem("password");
    if (!(emailField instanceof HTMLInputElement) ||
        !(passwordField instanceof HTMLInputElement)) return;
    emailField.value = email;
    passwordField.value = password;
    setStatus("Demo credentials filled");
  }

  return (
    <div className="demo-fill">
      <span>Local demo with synthetic records</span>
      <button className="login-demo-button" type="button" onClick={fillCredentials}>
        Fill demo login
      </button>
      <span className="sr-only" role="status">{status}</span>
    </div>
  );
}
