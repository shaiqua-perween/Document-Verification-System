import React, { useState, useEffect, useRef } from 'react';
import { FiMessageSquare, FiX, FiSend, FiMinimize2 } from 'react-icons/fi';
import apiService from '../services/api';
import './ChatbotWidget.css';

const ChatbotWidget = ({ user, activeRecordId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const messagesEndRef = useRef(null);
  const role = user?.role || 'user';

  // Load welcome message when widget is created
  useEffect(() => {
    const welcomeText = role === 'admin' 
      ? "Hello Administrator! I am your AI Verification Assistant. I can summarize system stats, explain OCR outputs, flag duplicate submissions, and answer database queries."
      : "Hello! I am your AI Verification Assistant. I can help guide you through document uploads, check why a submission was rejected, or explain reward points.";
    
    setMessages([
      { sender: 'bot', text: welcomeText }
    ]);
  }, [role]);

  // Scroll to bottom whenever messages list updates
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // Suggestion chips based on user role
  const getSuggestions = () => {
    if (role === 'admin') {
      const adminChips = [
        "Summarize system stats",
        "Show recent submissions",
        "What formats are supported?"
      ];
      if (activeRecordId) {
        adminChips.unshift(`Analyze document DV-${activeRecordId}`);
      }
      return adminChips;
    } else {
      const userChips = [
        "What documents are accepted?",
        "What formats are supported?",
        "How do I earn reward points?"
      ];
      if (activeRecordId) {
        userChips.unshift(`Why was document DV-${activeRecordId} rejected?`);
      }
      return userChips;
    }
  };

  // Helper function to safely render basic markdown structures
  const parseMarkdown = (text) => {
    if (!text) return '';
    let parsed = text;
    
    // Escape HTML to prevent XSS
    parsed = parsed
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Replace Bold tags (**text**)
    parsed = parsed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Replace inline code (`code`)
    parsed = parsed.replace(/`(.*?)`/g, '<code>$1</code>');

    // Handle lists: split lines, parse list items, group them
    const lines = parsed.split('\n');
    let inList = false;
    const processedLines = [];

    for (let line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
        const content = trimmed.substring(2);
        if (!inList) {
          processedLines.push('<ul>');
          inList = true;
        }
        processedLines.push(`<li>${content}</li>`);
      } else {
        if (inList) {
          processedLines.push('</ul>');
          inList = false;
        }
        processedLines.push(line);
      }
    }
    if (inList) {
      processedLines.push('</ul>');
    }

    return processedLines.join('<br />');
  };

  const handleSend = async (textToSend) => {
    const text = textToSend || inputValue;
    if (!text.trim() || isLoading) return;

    // Append user message
    const newMessages = [...messages, { sender: 'user', text }];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);

    try {
      // Call backend API chatbot route
      const token = localStorage.getItem('access_token');
      const response = await fetch('http://localhost:8000/api/chatbot/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          message: text,
          context_record_id: activeRecordId || null
        })
      });

      const data = await response.json();
      if (data && data.response) {
        setMessages([...newMessages, { sender: 'bot', text: data.response }]);
      } else {
        setMessages([...newMessages, { sender: 'bot', text: "I ran into a processing hiccup. Please try again shortly." }]);
      }
    } catch (err) {
      console.error("[CHATBOT CALL ERROR]", err);
      setMessages([...newMessages, { sender: 'bot', text: "Connection error. Make sure the FastAPI backend is running." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {/* Floating launcher trigger */}
      <button 
        className="chatbot-launcher" 
        onClick={() => setIsOpen(!isOpen)}
        title="Open Verification Assistant"
      >
        {isOpen ? <FiMinimize2 size={24} /> : <FiMessageSquare size={24} />}
      </button>

      {/* Expandable chat pane */}
      {isOpen && (
        <div className="chatbot-container">
          {/* Header */}
          <div className="chatbot-header">
            <div className="chatbot-header-info">
              <div className="chatbot-avatar">
                <FiMessageSquare size={16} />
              </div>
              <div>
                <span className="fw-bold d-block small font-outfit" style={{ letterSpacing: '0.3px' }}>AI Verification Assistant</span>
                <span className="extra-small text-white-50 font-outfit">Online <span className="chatbot-status"></span></span>
              </div>
            </div>
            <button className="chatbot-close-btn" onClick={() => setIsOpen(false)}>
              <FiX size={18} />
            </button>
          </div>

          {/* Messages list */}
          <div className="chatbot-messages">
            {messages.map((msg, index) => (
              <div key={index} className={`chatbot-msg-row ${msg.sender}`}>
                <div 
                  className="chatbot-bubble shadow-sm"
                  dangerouslySetInnerHTML={{ __html: parseMarkdown(msg.text) }}
                />
              </div>
            ))}
            
            {isLoading && (
              <div className="chatbot-msg-row bot">
                <div className="chatbot-bubble shadow-sm">
                  <div className="chatbot-typing">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggestion Chips */}
          <div className="chatbot-suggestions-container border-top border-light">
            {getSuggestions().map((chip, idx) => (
              <button 
                key={idx} 
                className="chatbot-chip"
                onClick={() => handleSend(chip)}
                disabled={isLoading}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Typing entry input */}
          <form 
            className="chatbot-input-area"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input 
              type="text" 
              className="chatbot-input-field font-outfit"
              placeholder="Ask me a question..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
            />
            <button 
              type="submit" 
              className="chatbot-send-btn shadow-sm"
              disabled={isLoading || !inputValue.trim()}
            >
              <FiSend size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default ChatbotWidget;
