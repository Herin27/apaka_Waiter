import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Bot, User, Minimize2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../api/axios';
import { Spinner } from '../ui';
import { cn } from '../../utils/cn';

export default function ChatSupportWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState([
    { role: 'model', content: 'Hi! I am Aapka Waiter AI Support Assistant. How can I help you today?' },
  ]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chat, isOpen]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!message.trim() || loading) return;

    const userMsg = message.trim();
    setMessage('');
    setChat((prev) => [...prev, { role: 'user', content: userMsg }]);
    setLoading(true);

    try {
      const response = await api.post('/ai/support', {
        message: userMsg,
        history: chat.map(m => ({ role: m.role, content: m.content })),
      });

      const aiResponse = response.data.data.text;
      setChat((prev) => [...prev, { role: 'model', content: aiResponse }]);
    } catch (error) {
      setChat((prev) => [...prev, { role: 'model', content: 'Sorry, I am having trouble connecting. Please try again later.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end print:hidden">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="mb-4 flex h-[450px] w-[320px] sm:w-[380px] flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-accent p-4 text-white">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                <span className="font-bold">AI Support</span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 hover:bg-white/20 transition cursor-pointer"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>

            {/* Chat Area */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-dotted-grid"
            >
              {chat.map((msg, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex flex-col max-w-[85%]",
                    msg.role === 'user' ? "ml-auto items-end" : "mr-auto items-start"
                  )}
                >
                  <div
                    className={cn(
                      "rounded-2xl px-4 py-2 text-sm",
                      msg.role === 'user'
                        ? "bg-accent text-white rounded-tr-none"
                        : "bg-surface-2 text-zinc-200 rounded-tl-none border border-border-subtle"
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex items-center gap-2 text-zinc-500 text-xs italic">
                  <Spinner size="xs" />
                  AI is thinking...
                </div>
              )}
            </div>

            {/* Input Area */}
            <form onSubmit={handleSendMessage} className="border-t border-border-subtle p-3 bg-surface-1">
              <div className="flex gap-2">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 rounded-xl bg-surface-2 border border-border-subtle px-3 py-2 text-sm text-white focus:outline-none focus:border-accent transition"
                />
                <button
                  type="submit"
                  disabled={!message.trim() || loading}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-orange-sm transition cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer",
          isOpen ? "bg-zinc-800 text-white" : "bg-accent text-white"
        )}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
