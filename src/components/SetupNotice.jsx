import { Container } from 'react-bootstrap';

export default function SetupNotice() {
  return (
    <Container className="py-5" style={{ maxWidth: 720 }}>
      <div className="alert alert-warning">
        <h1 className="h5">Firebase is not configured yet</h1>
        <p className="mb-2">
          Copy <code>.env.example</code> to <code>.env</code>, fill in the values from your Firebase web app
          (Project settings → Your apps), then restart <code>npm run dev</code>.
        </p>
        <p className="mb-0">For GitHub Pages, add the same values as repository secrets (see README.md).</p>
      </div>
    </Container>
  );
}
