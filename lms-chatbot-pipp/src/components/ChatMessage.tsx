import React from 'react';
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw"; // 👉 Tambahkan ini

interface Message {
  text: string;
  isUser: boolean;
}

interface ChatMessageProps {
  message: Message;
  children?: React.ReactNode;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, children }) => {
  return (
    <div>
      <div style={{ textAlign: message.isUser ? 'right' : 'left' }}>
        <div
          className="grayish-message-box mb-3 w-75"
          style={{ width: 'auto', padding: '0.5rem', display: 'inline-block' }}
        >
          <div className="markdown-content" style={{ height: "auto", alignItems: "center" }}>
            <ReactMarkdown rehypePlugins={[rehypeRaw]}>
              {message.text}
            </ReactMarkdown>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
