import React from 'react';
import './AgentDashboard.css';

const AgentDashboard: React.FC = () => {
  return (
    <div className="agent-dashboard">
      <div className="dashboard-header">
        <div className="brand-info">
          <h1>Brush On Block - Agent Dashboard</h1>
          <p>Customer Service Management Portal</p>
        </div>
        <div className="agent-info">
          <div className="agent-status online">
            <span className="status-dot"></span>
            Online
          </div>
          <div className="agent-name">Agent Portal</div>
        </div>
      </div>

      <div className="dashboard-content">
        <div className="stats-grid">
          <div className="stat-card">
            <h3>Active Chats</h3>
            <div className="stat-number">3</div>
            <div className="stat-label">conversations</div>
          </div>
          <div className="stat-card">
            <h3>Queue</h3>
            <div className="stat-number">5</div>
            <div className="stat-label">waiting</div>
          </div>
          <div className="stat-card">
            <h3>Today</h3>
            <div className="stat-number">12</div>
            <div className="stat-label">resolved</div>
          </div>
          <div className="stat-card">
            <h3>Avg Response</h3>
            <div className="stat-number">2.3</div>
            <div className="stat-label">minutes</div>
          </div>
        </div>

        <div className="dashboard-main">
          <div className="conversation-list">
            <h2>Active Conversations</h2>
            <div className="conversation-item">
              <div className="customer-info">
                <div className="customer-avatar">JD</div>
                <div className="customer-details">
                  <div className="customer-name">Jane Doe</div>
                  <div className="last-message">Questions about SPF 30 powder application...</div>
                  <div className="message-time">2 minutes ago</div>
                </div>
              </div>
              <div className="conversation-status priority-high">High Priority</div>
            </div>
            
            <div className="conversation-item">
              <div className="customer-info">
                <div className="customer-avatar">MS</div>
                <div className="customer-details">
                  <div className="customer-name">Mike Smith</div>
                  <div className="last-message">Shipping inquiry for recent order...</div>
                  <div className="message-time">5 minutes ago</div>
                </div>
              </div>
              <div className="conversation-status priority-normal">Normal</div>
            </div>

            <div className="conversation-item">
              <div className="customer-info">
                <div className="customer-avatar">AL</div>
                <div className="customer-details">
                  <div className="customer-name">Anna Lee</div>
                  <div className="last-message">Sensitive skin compatibility question...</div>
                  <div className="message-time">8 minutes ago</div>
                </div>
              </div>
              <div className="conversation-status priority-normal">Normal</div>
            </div>
          </div>

          <div className="quick-actions">
            <h2>Quick Actions</h2>
            <div className="action-buttons">
              <button className="action-btn primary">Take Next in Queue</button>
              <button className="action-btn">View Knowledge Base</button>
              <button className="action-btn">Update Status</button>
              <button className="action-btn">Generate Report</button>
            </div>

            <div className="knowledge-shortcuts">
              <h3>Quick Responses</h3>
              <div className="shortcut-item">
                <strong>Product Application:</strong> 
                <p>For best results with our SPF 30 powder...</p>
              </div>
              <div className="shortcut-item">
                <strong>Shipping Info:</strong>
                <p>Orders typically ship within 1-2 business days...</p>
              </div>
              <div className="shortcut-item">
                <strong>Sensitive Skin:</strong>
                <p>Our mineral formula is gentle and non-comedogenic...</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="navigation-links">
        <a href="/" className="nav-link">Customer View</a>
        <a href="/admin" className="nav-link">Admin Panel</a>
      </div>
    </div>
  );
};

export default AgentDashboard;