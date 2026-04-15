/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { LiveSession, SessionState } from './lib/live-session';
import { Mic, MicOff, Loader2 } from 'lucide-react';

export default function App() {
  const [state, setState] = useState<SessionState>('disconnected');
  const [volume, setVolume] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionRef = useRef<LiveSession | null>(null);

  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        sessionRef.current.stop();
      }
    };
  }, []);

  const toggleSession = () => {
    setErrorMsg(null);
    if (state === 'disconnected') {
      const session = new LiveSession();
      session.onStateChange = setState;
      session.onVolumeChange = setVolume;
      session.onError = setErrorMsg;
      session.start();
      sessionRef.current = session;
    } else {
      if (sessionRef.current) {
        sessionRef.current.stop();
        sessionRef.current = null;
      }
    }
  };

  // Calculate dynamic scale and glow based on volume
  const scale = state === 'speaking' ? 1 + Math.random() * 0.1 : 
                state === 'listening' ? 1 + volume * 5 : 1;
                
  const glowOpacity = state === 'speaking' ? 0.8 : 
                      state === 'listening' ? 0.4 + volume * 2 : 0;

  return (
    <div className="min-h-screen bg-bg-color text-text-main flex flex-col items-center justify-center overflow-hidden relative font-sans">
      {/* Background ambient glow */}
      <motion.div 
        className="absolute inset-0 mesh-bg pointer-events-none"
        animate={{
          opacity: state === 'speaking' ? 0.8 : state === 'listening' ? 0.4 : 0.1
        }}
        transition={{ duration: 1 }}
      />

      {/* Top Navigation Bar */}
      <nav className="absolute top-0 w-full px-8 py-8 md:px-12 flex justify-between items-center z-20">
        <h1 className="font-extrabold text-2xl tracking-tight lowercase text-gradient">fridaya.</h1>
      </nav>

      <main className="z-10 flex flex-col items-center gap-10">
        <div className="relative flex items-center justify-center w-80 h-80">
          {/* Outer pulse rings */}
          {state !== 'disconnected' && (
            <>
              <motion.div
                className="absolute inset-0 rounded-full orb-outer-bg"
                animate={{ scale: [1, 1.2, 1.5], opacity: [0.8, 0.4, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
              />
              <motion.div
                className="absolute inset-0 rounded-full orb-outer-bg"
                animate={{ scale: [1, 1.2, 1.5], opacity: [0.8, 0.4, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeOut", delay: 1 }}
              />
            </>
          )}

          {/* Main Orb */}
          <motion.button
            onClick={toggleSession}
            className={`relative z-10 w-36 h-36 rounded-full flex items-center justify-center transition-all duration-500 ${
              state === 'disconnected' ? 'bg-glass-bg border border-glass-border text-text-muted hover:bg-white/5' : 
              'bg-white orb-shadow text-accent-primary'
            }`}
            animate={{ 
              scale: state === 'connecting' ? [1, 1.05, 1] : scale,
            }}
            transition={{ 
              scale: state === 'connecting' 
                ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" } 
                : { type: 'spring', stiffness: 300, damping: 20 }
            }}
          >
            {state === 'disconnected' ? (
              <MicOff className="w-8 h-8" />
            ) : state === 'connecting' ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </motion.button>
        </div>

        <div className="text-center space-y-2">
          <p className="text-[12px] uppercase tracking-[0.3em] text-accent-primary font-bold">
            {state === 'disconnected' ? 'Offline' : 
             state === 'connecting' ? 'Connecting...' : 
             state === 'listening' ? 'Listening' : 'Speaking'}
          </p>
          {errorMsg && (
            <p className="text-red-400 text-sm max-w-xs mx-auto mt-4">
              {errorMsg}
            </p>
          )}
        </div>
      </main>

      {/* Interaction Bar */}
      <footer className="absolute bottom-12 flex items-center gap-8 glass-panel px-8 py-4 rounded-full z-20">
        <div className="text-[11px] bg-white/5 px-4 py-1.5 rounded-full text-accent-secondary border border-accent-secondary/20">
          Mood: Sassy
        </div>
        <div className="text-[13px] text-text-muted hidden md:block">
          Tap the orb to {state === 'disconnected' ? 'connect' : 'disconnect'}.
        </div>
      </footer>
    </div>
  );
}
