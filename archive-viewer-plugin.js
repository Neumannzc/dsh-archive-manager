/**
 * Archive Viewer Dynamic Plugin
 * 
 * This plugin demonstrates the click-to-open functionality for archived sessions.
 * It adds:
 * 1. A Host RPC to read session content
 * 2. A Client overlay modal to preview session content
 */

// Host plugin
function hostPlugin(ctx) {
  var harness = ctx.get('harness');
  var sessionQuery = ctx.get('sessionQuery');
  
  if (harness === undefined) return;
  
  // RPC to read session events for preview
  harness.handle('archive-viewer.readSession', async function(args) {
    var sessionId = args.sessionId;
    if (typeof sessionId !== 'string') {
      return { error: 'Invalid sessionId' };
    }
    
    if (sessionQuery === undefined) {
      return { error: 'sessionQuery not available' };
    }
    
    try {
      var snapshot = await sessionQuery.readSession(sessionId);
      var events = [];
      var src = snapshot.events || [];
      var limit = Math.min(src.length, 50);
      
      for (var i = 0; i < limit; i++) {
        var e = src[i];
        var content = '';
        if (typeof e.content === 'string') {
          content = e.content.slice(0, 500);
        } else if (Array.isArray(e.content)) {
          content = JSON.stringify(e.content).slice(0, 500);
        } else {
          content = '[complex content]';
        }
        
        events.push({
          seq: e.seq,
          kind: e.kind,
          role: e.role || '',
          content: content
        });
      }
      
      return { events: events, totalEvents: src.length };
    } catch (error) {
      return { error: String(error) };
    }
  });
}

// Client plugin
function clientPlugin(ctx) {
  var slots = ctx.get('slots');
  var sessions = ctx.get('sessions');
  var styles = ctx.get('styles');
  var host = ctx.get('host');
  
  if (slots === undefined || sessions === undefined) return;
  
  // Inject styles for the session viewer
  if (styles !== undefined) {
    styles.insert('.archive-viewer-overlay{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:1000}.archive-viewer-modal{background:var(--dsw-alias-bg-primary,#fff);border-radius:12px;width:80%;max-width:800px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.3)}.archive-viewer-header{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--dsw-alias-border-subtle,#e5e5e5)}.archive-viewer-title{font-size:16px;font-weight:600;color:var(--dsw-alias-label-primary);margin:0}.archive-viewer-close{background:none;border:none;cursor:pointer;padding:4px 8px;border-radius:4px;color:var(--dsw-alias-label-tertiary);font-size:16px}.archive-viewer-close:hover{background:var(--dsw-alias-interactive-bg-hover)}.archive-viewer-content{flex:1;overflow-y:auto;padding:16px 20px}.archive-viewer-event{padding:12px;margin-bottom:8px;border-radius:8px;background:var(--dsw-alias-bg-secondary,#f5f5f5)}.archive-viewer-event-role{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);margin-bottom:4px;text-transform:uppercase}.archive-viewer-event-content{font-size:14px;color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word}.archive-viewer-loading{display:flex;align-items:center;justify-content:center;padding:40px;color:var(--dsw-alias-label-tertiary)}.archive-viewer-footer{padding:12px 20px;border-top:1px solid var(--dsw-alias-border-subtle,#e5e5e5);display:flex;justify-content:flex-end;gap:8px}.archive-viewer-btn{padding:8px 16px;border-radius:6px;font-size:14px;cursor:pointer}.archive-viewer-btn-primary{background:var(--dsw-alias-accent-primary,#0066ff);color:white;border:none}.archive-viewer-btn-secondary{background:none;border:1px solid var(--dsw-alias-border-subtle,#e5e5e5);color:var(--dsw-alias-label-primary)}');
  }
  
  // Store for managing the viewer state
  var viewerState = { open: false, sessionId: null, title: '', events: [], loading: false };
  var setViewerState = null;
  
  // Create the viewer component
  function ArchiveViewerModal() {
    var pair = React.useState(viewerState);
    var state = pair[0];
    setViewerState = pair[1];
    
    if (!state.open) return null;
    
    function handleClose() {
      viewerState = { open: false, sessionId: null, title: '', events: [], loading: false };
      setViewerState(viewerState);
    }
    
    function handleOpenSession() {
      if (state.sessionId) {
        sessions.open(state.sessionId);
        handleClose();
      }
    }
    
    var events = [];
    for (var i = 0; i < state.events.length; i++) {
      var ev = state.events[i];
      events.push(React.createElement('div', { key: i, className: 'archive-viewer-event' },
        React.createElement('div', { className: 'archive-viewer-event-role' }, ev.role || ev.kind || 'unknown'),
        React.createElement('div', { className: 'archive-viewer-event-content' }, ev.content || '')
      ));
    }
    
    var content;
    if (state.loading) {
      content = React.createElement('div', { className: 'archive-viewer-loading' }, 'Loading...');
    } else if (state.events.length === 0) {
      content = React.createElement('div', { className: 'archive-viewer-loading' }, 'No messages found');
    } else {
      content = events;
    }
    
    return React.createElement('div', { className: 'archive-viewer-overlay', onClick: handleClose },
      React.createElement('div', { className: 'archive-viewer-modal', onClick: function(e) { e.stopPropagation(); } },
        React.createElement('div', { className: 'archive-viewer-header' },
          React.createElement('h3', { className: 'archive-viewer-title' }, state.title || 'Session Preview'),
          React.createElement('button', { className: 'archive-viewer-close', onClick: handleClose }, '\u2715')
        ),
        React.createElement('div', { className: 'archive-viewer-content' }, content),
        React.createElement('div', { className: 'archive-viewer-footer' },
          React.createElement('button', { className: 'archive-viewer-btn archive-viewer-btn-secondary', onClick: handleClose }, 'Close'),
          React.createElement('button', { className: 'archive-viewer-btn archive-viewer-btn-primary', onClick: handleOpenSession }, 'Open Full Session')
        )
      )
    );
  }
  
  // Register the modal in the overlay slot
  slots.inject('shell.overlay', function() {
    return slots.register(
      { name: 'shell.overlay', id: 'archive-viewer-modal' },
      ArchiveViewerModal
    );
  });
  
  // Provide the archiveViewer service
  ctx.provide('archiveViewer', {
    preview: async function(sessionId, title) {
      viewerState = { open: true, sessionId: sessionId, title: title || 'Session', events: [], loading: true };
      if (setViewerState) setViewerState(viewerState);
      
      if (host !== undefined) {
        try {
          var result = await host.call('archive-viewer.readSession', { sessionId: sessionId });
          if (result && !result.error) {
            viewerState = { open: true, sessionId: sessionId, title: title || 'Session', events: result.events || [], loading: false };
          } else {
            viewerState = { open: true, sessionId: sessionId, title: title || 'Session', events: [], loading: false };
          }
        } catch (err) {
          viewerState = { open: true, sessionId: sessionId, title: title || 'Session', events: [], loading: false };
        }
      } else {
        viewerState = { open: true, sessionId: sessionId, title: title || 'Session', events: [], loading: false };
      }
      if (setViewerState) setViewerState(viewerState);
    }
  });
}

// Export for dynamic plugin loading
module.exports = { host: hostPlugin, client: clientPlugin };
