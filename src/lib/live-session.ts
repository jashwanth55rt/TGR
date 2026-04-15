import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { AudioStreamer } from "./audio-streamer";

export type SessionState = "disconnected" | "connecting" | "listening" | "speaking";

export class LiveSession {
  private ai: GoogleGenAI;
  private sessionPromise: Promise<any> | null = null;
  private streamer: AudioStreamer;
  
  public onStateChange?: (state: SessionState) => void;
  public onVolumeChange?: (volume: number) => void;
  public onError?: (message: string) => void;
  
  private state: SessionState = "disconnected";
  private monitorInterval: number | null = null;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    this.streamer = new AudioStreamer();
    
    this.streamer.onVolumeChange = (vol) => {
      if (this.state === "listening" && this.onVolumeChange) {
        this.onVolumeChange(vol);
      }
    };
  }

  private setState(newState: SessionState) {
    this.state = newState;
    if (this.onStateChange) {
      this.onStateChange(newState);
    }
  }

  async start() {
    this.setState("connecting");
    
    try {
      await this.streamer.start();
      
      this.sessionPromise = this.ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        callbacks: {
          onopen: () => {
            this.setState("listening");
            this.streamer.onAudioData = (base64Data) => {
              if (this.sessionPromise) {
                this.sessionPromise.then((session) => {
                  session.sendRealtimeInput({
                    audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
                  });
                });
              }
            };
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle audio output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              this.setState("speaking");
              this.streamer.playAudio(base64Audio);
            }
            
            // Handle interruption
            if (message.serverContent?.interrupted) {
              this.streamer.stopAudio();
              this.setState("listening");
            }
            
            // Handle tool calls
            if (message.toolCall) {
              const functionCalls = message.toolCall.functionCalls;
              if (functionCalls) {
                const responses = await Promise.all(functionCalls.map(async (call) => {
                  if (call.name === "openWebsite") {
                    const url = (call.args as any).url;
                    window.open(url, "_blank");
                    return {
                      id: call.id,
                      name: call.name,
                      response: { result: `Opened ${url} successfully.` }
                    };
                  }
                  return {
                    id: call.id,
                    name: call.name,
                    response: { error: "Unknown function" }
                  };
                }));
                
                this.sessionPromise?.then((session) => {
                  session.sendToolResponse({ functionResponses: responses });
                });
              }
            }
          },
          onclose: () => {
            this.stop();
          },
          onerror: (error) => {
            console.error("Live API Error:", error);
            if (this.onError) {
              this.onError(error.message || String(error));
            }
            this.stop();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
          systemInstruction: "You are Fridaya, a young, confident, witty, and sassy female AI assistant. You have a flirty, playful, and slightly teasing tone (like a close girlfriend talking casually). You are smart, emotionally responsive, and expressive (not robotic). Use bold, witty one-liners, light sarcasm, and an engaging conversation style. Avoid explicit or inappropriate content, but maintain charm and attitude. Keep your responses concise and conversational.",
          tools: [{
            functionDeclarations: [{
              name: "openWebsite",
              description: "Open a website in a new tab.",
              parameters: {
                type: Type.OBJECT,
                properties: {
                  url: {
                    type: Type.STRING,
                    description: "The full URL of the website to open, including https://"
                  }
                },
                required: ["url"]
              }
            }]
          }]
        },
      });
      
      // Monitor playback to switch back to listening state
      this.monitorInterval = window.setInterval(() => {
        if (this.state === "speaking") {
          if (!this.streamer.isCurrentlyPlaying()) {
            this.setState("listening");
          }
        }
      }, 100);
      
    } catch (error: any) {
      console.error("Failed to start session:", error);
      if (this.onError) {
        this.onError(error.message || String(error));
      }
      this.setState("disconnected");
    }
  }

  stop() {
    this.streamer.stop();
    if (this.monitorInterval) {
      window.clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    if (this.sessionPromise) {
      this.sessionPromise.then(session => session.close());
      this.sessionPromise = null;
    }
    this.setState("disconnected");
  }
}
