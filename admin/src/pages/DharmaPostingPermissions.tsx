import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
type Suspension = {
  user_id: number;
  devotee_name: string;
  reason: string;
  is_active: boolean;
  updated_at: string;
};
type ResponseData = {
  success: boolean;
  message?: string;
  suspensions?: Suspension[];
};
export default function DharmaPostingPermissions({
  selectedAuthor,
}: {
  selectedAuthor: { id: number; name: string } | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [users, setUsers] = useState<Suspension[]>([]);
  const [userId, setUserId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedName, setSelectedName] = useState('');
  useEffect(() => {
    if (!selectedAuthor) return;
    setUserId(String(selectedAuthor.id));
    setSelectedName(selectedAuthor.name);
    setReason('');
    setError('');
    setSuccess('');
    setExpanded(true);
  }, [selectedAuthor]);
  const lock = useRef(false);
  const requestRef = useRef(0);
  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError('');
    setUsers([]);
    try {
      const result = await apiRequest<ResponseData>(
        '/admin/dharma/suspensions'
      );
      if (!result.success || !Array.isArray(result.suspensions)) {
        throw new Error('Unable to load suspended devotees.');
      }
      if (request === requestRef.current) {
        setUsers(result.suspensions);
      }
    } catch {
      if (request === requestRef.current) {
        setError('Unable to load suspended devotees.');
      }
    } finally {
      if (request === requestRef.current) {
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    if (expanded) void load();
    return () => {
      requestRef.current++;
    };
  }, [expanded, load]);
  const updatePermission = async (
    id: number,
    active: boolean,
    name?: string
  ) => {
    if (lock.current || loading) return;
    setError('');
    setSuccess('');
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      setError('Enter a valid devotee user ID.');
      return;
    }
    const cleanReason = reason.trim();
    const targetName =
      selectedAuthor?.id === id
        ? selectedName
        : '';
    if (
      active &&
      (
        !cleanReason ||
        cleanReason.length > 500 ||
        /[\u0000-\u001F\u007F]/.test(cleanReason)
      )
    ) {
      setError('Enter a valid reason of 1 to 500 characters.');
      return;
    }
    const confirmed = window.confirm(
      active
        ? `Suspend Dharma posting for ${targetName || "user"} (#${id})? Verify the devotee ID before continuing. Other temple services will remain available.`
        : `Restore Dharma posting for ${name || 'user'} (#${id})?`
    );
    if (!confirmed) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await apiRequest<ResponseData>(
        `/admin/dharma/suspensions/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(
            active
              ? { is_active: true, reason: cleanReason }
              : { is_active: false }
          ),
        }
      );
      if (!result.success) {
        throw new Error('Unable to update permission.');
      }
      setSuccess(
        active
          ? 'Dharma posting permission suspended.'
          : 'Dharma posting permission restored.'
      );
      setUserId('');
      setReason('');
      await load();
    } catch {
      setError(
        'Unable to update permission. Refresh and verify the current status.'
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const buttonStyle = {
    padding: '10px 16px',
    borderRadius: 8,
    border: '1px solid #6B1720',
    background: '#6B1720',
    color: '#FFFFFF',
    cursor: busy ? 'wait' : 'pointer',
    fontWeight: 600,
  } as const;
  return (
    <section style={{
      padding: 20,
      marginBottom: 20,
      background: '#FFFDF8',
      border: '1px solid #E8DCCB',
      borderRadius: 12,
      color: '#30241F',
    }}>
      <button
        type="button"
        disabled={busy}
        aria-expanded={expanded}
        style={buttonStyle}
        onClick={() => setExpanded(value => !value)}
      >
        {expanded ? 'Close' : 'Manage'} Dharma Posting Permissions
      </button>
      {expanded && (
        <div style={{ marginTop: 20 }}>
          <h3>Dharma Posting Suspension</h3>
          {selectedAuthor &&
           userId === String(selectedAuthor.id) && (
            <p style={{ fontWeight: 700 }}>
              Selected devotee: {selectedName}
              {' (#' + selectedAuthor.id + ')'}
            </p>
          )}
          <p>
            Restrict new questions, community answers and answer
            editing. Existing approved content and other temple
            services remain unaffected.
          </p>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'end',
            gap: 12,
            marginTop: 16,
          }}>
            <label style={{ display: 'grid', gap: 6 }}>
              Devotee User ID
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={userId}
                disabled={busy}
                onChange={event => setUserId(
                  event.target.value.replace(/\D/g, '')
                )}
                placeholder="Enter user ID"
                style={{ padding: 10, borderRadius: 6 }}
              />
            </label>
            <label style={{
              display: 'grid',
              gap: 6,
              flex: '1 1 250px',
            }}>
              Suspension Reason
              <input
                value={reason}
                disabled={busy}
                maxLength={500}
                onChange={event => setReason(event.target.value)}
                placeholder="Enter moderation reason"
                style={{ padding: 10, borderRadius: 6 }}
              />
              <small>{reason.length}/500 characters</small>
            </label>
            <button
              type="button"
              style={buttonStyle}
              disabled={busy || loading || !userId || !reason.trim()}
              onClick={() => void updatePermission(Number(userId), true)}
            >
              Suspend Posting
            </button>
          </div>
          {error && (
            <p role="alert" style={{ color: '#B42318' }}>
              {error}
            </p>
          )}
          {success && (
            <p role="status" style={{ color: '#347C52' }}>
              {success}
            </p>
          )}
          <hr style={{
            margin: '24px 0',
            border: 0,
            borderTop: '1px solid #E8DCCB',
          }} />
          <h3>Currently Suspended Devotees</h3>
          <button
            type="button"
            style={buttonStyle}
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Refresh
          </button>
          {loading ? (
            <p>Loading...</p>
          ) : !error && users.length === 0 ? (
            <p>No suspended devotees.</p>
          ) : (
            users.map(user => (
              <div
                key={user.user_id}
                style={{
                  marginTop: 12,
                  padding: 16,
                  border: '1px solid #E8DCCB',
                  borderRadius: 10,
                  background: '#FFFFFF',
                  overflowWrap: 'anywhere',
                }}
              >
                <strong>
                  {user.devotee_name} (#{user.user_id})
                </strong>
                <p>Reason: {user.reason}</p>
                <p>
                  Status: Suspended
                </p>
                <button
                  type="button"
                  disabled={busy || loading}
                  style={{
                    ...buttonStyle,
                    background: '#347C52',
                    borderColor: '#347C52',
                  }}
                  onClick={() => void updatePermission(
                    user.user_id,
                    false,
                    user.devotee_name
                  )}
                >
                  Restore Posting Permission
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}