import React, { useState } from 'react';
import './AdminPanel.css';

const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <div className="overview-content">
            <div className="metrics-grid">
              <div className="metric-card">
                <h3>Total Conversations</h3>
                <div className="metric-value">1,247</div>
                <div className="metric-change positive">+12% this week</div>
              </div>
              <div className="metric-card">
                <h3>AI Resolution Rate</h3>
                <div className="metric-value">78%</div>
                <div className="metric-change positive">+5% this week</div>
              </div>
              <div className="metric-card">
                <h3>Avg Response Time</h3>
                <div className="metric-value">1.8min</div>
                <div className="metric-change negative">+0.2min this week</div>
              </div>
              <div className="metric-card">
                <h3>Customer Satisfaction</h3>
                <div className="metric-value">4.6/5</div>
                <div className="metric-change positive">+0.1 this week</div>
              </div>
            </div>

            <div className="charts-section">
              <div className="chart-placeholder">
                <h4>Conversation Volume (Last 7 Days)</h4>
                <div className="chart-mock">📊 Chart visualization would go here</div>
              </div>
              <div className="chart-placeholder">
                <h4>Topic Distribution</h4>
                <div className="topic-list">
                  <div className="topic-item">
                    <span>Product Application</span>
                    <span className="percentage">35%</span>
                  </div>
                  <div className="topic-item">
                    <span>Shipping & Orders</span>
                    <span className="percentage">28%</span>
                  </div>
                  <div className="topic-item">
                    <span>Ingredient Questions</span>
                    <span className="percentage">22%</span>
                  </div>
                  <div className="topic-item">
                    <span>Returns & Refunds</span>
                    <span className="percentage">15%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'knowledge':
        return (
          <div className="knowledge-content">
            <div className="knowledge-header">
              <h3>Knowledge Base Management</h3>
              <button className="add-btn">+ Add New Article</button>
            </div>
            
            <div className="knowledge-stats">
              <div className="stat-item">
                <span className="stat-number">156</span>
                <span className="stat-label">Articles</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">89%</span>
                <span className="stat-label">AI Accuracy</span>
              </div>
              <div className="stat-item">
                <span className="stat-number">12</span>
                <span className="stat-label">Pending Review</span>
              </div>
            </div>

            <div className="knowledge-list">
              <div className="knowledge-item">
                <div className="item-info">
                  <h4>SPF 30 Powder Application Guide</h4>
                  <p>Comprehensive guide for optimal application of mineral powder sunscreen</p>
                  <div className="item-meta">
                    <span>Category: Product Usage</span>
                    <span>Last Updated: 2 days ago</span>
                  </div>
                </div>
                <div className="item-actions">
                  <button className="edit-btn">Edit</button>
                  <button className="delete-btn">Delete</button>
                </div>
              </div>

              <div className="knowledge-item">
                <div className="item-info">
                  <h4>Sensitive Skin Compatibility</h4>
                  <p>Information about zinc oxide benefits for sensitive skin types</p>
                  <div className="item-meta">
                    <span>Category: Ingredients</span>
                    <span>Last Updated: 1 week ago</span>
                  </div>
                </div>
                <div className="item-actions">
                  <button className="edit-btn">Edit</button>
                  <button className="delete-btn">Delete</button>
                </div>
              </div>

              <div className="knowledge-item">
                <div className="item-info">
                  <h4>Shipping and Return Policy</h4>
                  <p>Complete policy information for customer orders and returns</p>
                  <div className="item-meta">
                    <span>Category: Policies</span>
                    <span>Last Updated: 3 days ago</span>
                  </div>
                </div>
                <div className="item-actions">
                  <button className="edit-btn">Edit</button>
                  <button className="delete-btn">Delete</button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'agents':
        return (
          <div className="agents-content">
            <div className="agents-header">
              <h3>Agent Management</h3>
              <button className="add-btn">+ Add New Agent</button>
            </div>

            <div className="agents-list">
              <div className="agent-item">
                <div className="agent-info">
                  <div className="agent-avatar">SJ</div>
                  <div className="agent-details">
                    <h4>Sarah Johnson</h4>
                    <p>sarah.johnson@brushonblock.com</p>
                    <div className="agent-specialties">
                      <span className="specialty">Product Knowledge</span>
                      <span className="specialty">Skincare</span>
                    </div>
                  </div>
                </div>
                <div className="agent-stats">
                  <div className="stat">
                    <span className="stat-value">87</span>
                    <span className="stat-label">Conversations</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">4.8</span>
                    <span className="stat-label">Rating</span>
                  </div>
                </div>
                <div className="agent-status online">Online</div>
              </div>

              <div className="agent-item">
                <div className="agent-info">
                  <div className="agent-avatar">MC</div>
                  <div className="agent-details">
                    <h4>Mike Chen</h4>
                    <p>mike.chen@brushonblock.com</p>
                    <div className="agent-specialties">
                      <span className="specialty">Technical Support</span>
                      <span className="specialty">Orders</span>
                    </div>
                  </div>
                </div>
                <div className="agent-stats">
                  <div className="stat">
                    <span className="stat-value">64</span>
                    <span className="stat-label">Conversations</span>
                  </div>
                  <div className="stat">
                    <span className="stat-value">4.6</span>
                    <span className="stat-label">Rating</span>
                  </div>
                </div>
                <div className="agent-status away">Away</div>
              </div>
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="settings-content">
            <h3>System Settings</h3>
            
            <div className="settings-section">
              <h4>AI Configuration</h4>
              <div className="setting-item">
                <label>AI Confidence Threshold</label>
                <input type="range" min="0" max="100" defaultValue="70" />
                <span>70%</span>
              </div>
              <div className="setting-item">
                <label>Escalation Triggers</label>
                <div className="checkbox-group">
                  <label><input type="checkbox" defaultChecked /> Low confidence responses</label>
                  <label><input type="checkbox" defaultChecked /> Negative sentiment detection</label>
                  <label><input type="checkbox" defaultChecked /> Multiple exchanges (3+)</label>
                  <label><input type="checkbox" defaultChecked /> Direct human requests</label>
                </div>
              </div>
            </div>

            <div className="settings-section">
              <h4>Notification Settings</h4>
              <div className="setting-item">
                <label><input type="checkbox" defaultChecked /> Email alerts for escalations</label>
              </div>
              <div className="setting-item">
                <label><input type="checkbox" defaultChecked /> Daily performance reports</label>
              </div>
              <div className="setting-item">
                <label><input type="checkbox" /> Weekly analytics summary</label>
              </div>
            </div>

            <div className="settings-actions">
              <button className="save-btn">Save Settings</button>
              <button className="reset-btn">Reset to Defaults</button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="admin-panel">
      <div className="admin-header">
        <div className="brand-info">
          <h1>Brush On Block - Admin Panel</h1>
          <p>AI Customer Service Management System</p>
        </div>
        <div className="admin-info">
          <div className="admin-name">Admin User</div>
          <div className="logout-btn">Logout</div>
        </div>
      </div>

      <div className="admin-navigation">
        <button 
          className={`nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          📊 Overview
        </button>
        <button 
          className={`nav-tab ${activeTab === 'knowledge' ? 'active' : ''}`}
          onClick={() => setActiveTab('knowledge')}
        >
          📚 Knowledge Base
        </button>
        <button 
          className={`nav-tab ${activeTab === 'agents' ? 'active' : ''}`}
          onClick={() => setActiveTab('agents')}
        >
          👥 Agents
        </button>
        <button 
          className={`nav-tab ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          ⚙️ Settings
        </button>
      </div>

      <div className="admin-content">
        {renderContent()}
      </div>

      <div className="navigation-links">
        <a href="/" className="nav-link">Customer View</a>
        <a href="/agent" className="nav-link">Agent Dashboard</a>
      </div>
    </div>
  );
};

export default AdminPanel;