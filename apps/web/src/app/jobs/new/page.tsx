"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
export default function NewJob() {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <div className="crumb">
        <Link href="/jobs">Jobs</Link>
        <span>/</span>New role
      </div>
      <header className="page-head">
        <div>
          <p className="eyebrow">Role setup</p>
          <h1>Create a job</h1>
          <p>Start with the description your hiring team uses.</p>
        </div>
      </header>
      <form
        className="panel form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          data.set(
            "mode",
            ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
              ?.value ?? "generate",
          );
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/jobs", {
              method: "POST",
              body: data,
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            router.push("/jobs/" + result.id + "/rubric");
          } catch (err) {
            setError(String(err));
            setBusy(false);
          }
        }}
      >
        <label>
          Job title
          <input
            name="title"
            required
            minLength={2}
            maxLength={150}
            placeholder="e.g. Senior Platform Engineer"
          />
        </label>
        <label>
          Job description
          <textarea
            rows={9}
            name="jdText"
            placeholder="Responsibilities, experience and qualifications…"
          />
        </label>
        <label>
          Or upload a description
          <input type="file" name="file" accept=".pdf,.docx" />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button disabled={busy} value="generate">
            {busy ? "Saving…" : "Generate rubric"}
          </button>
          <button className="secondary" disabled={busy} value="manual">
            Build manually
          </button>
        </div>
      </form>
    </>
  );
}
