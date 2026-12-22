# Security and privacy

- The dashboard listens on 127.0.0.1 only, and each start creates a new access token.
- Job postings are treated as data. The AI has no tools, so text in a posting cannot make it act.
- Emails need an approval in the dashboard. The command line refuses that action. This guards against mistakes: a program with full access to your computer could still get around it.
- API keys are stored unencrypted in `workspace/secrets.json`. Protect your computer account, and do not put the project in a shared folder.
- To delete your data, delete the `workspace/` folder.

Please report a security problem through "Report a vulnerability" on the Security tab of the GitHub repository, not in a public issue. Never include your resume or keys.
