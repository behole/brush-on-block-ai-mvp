import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import ChatWidget from './components/chat-widget/ChatWidget';
import AgentDashboard from './components/agent-dashboard/AgentDashboard';
import AdminPanel from './components/admin-panel/AdminPanel';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          {/* Default route - Customer Chat Interface */}
          <Route path="/" element={<ChatWidget />} />
          
          {/* Agent Dashboard */}
          <Route path="/agent" element={<AgentDashboard />} />
          
          {/* Admin Panel */}
          <Route path="/admin" element={<AdminPanel />} />
          
          {/* Catch all route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;