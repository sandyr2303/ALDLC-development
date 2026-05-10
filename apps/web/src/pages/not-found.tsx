import { useNavigate } from 'react-router'

export default function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div style={{
      padding: 32, fontFamily: 'var(--font-ui)', color: 'var(--text-primary)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      minHeight: '60vh', gap: 12, textAlign: 'center'
    }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 48, color: 'var(--border-default)' }}>404</span>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, margin: 0 }}>
        Page not found
      </h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}>
        This route doesn't exist yet.
      </p>
      <button
        onClick={() => navigate('/')}
        style={{
          marginTop: 8, padding: '6px 16px', background: 'var(--agent-build)', color: '#fff',
          border: 'none', borderRadius: 4, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-ui)'
        }}
      >
        Back to Dashboard
      </button>
    </div>
  )
}
