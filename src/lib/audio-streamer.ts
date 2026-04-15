export class AudioStreamer {
  private recordContext: AudioContext | null = null;
  private playContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  
  private nextPlayTime = 0;
  
  public onAudioData?: (base64Data: string) => void;
  public onVolumeChange?: (volume: number) => void;

  async start() {
    // Playback context (24kHz)
    this.playContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    // Recording context (16kHz)
    this.recordContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });
    } catch (err: any) {
      if (err.name === 'NotAllowedError' || err.message.includes('Permission denied')) {
        throw new Error('Microphone access denied. Please allow microphone permissions in your browser settings.');
      }
      throw err;
    }
    
    this.source = this.recordContext.createMediaStreamSource(this.mediaStream);
    this.processor = this.recordContext.createScriptProcessor(4096, 1, 1);
    
    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Calculate volume for UI
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      if (this.onVolumeChange) {
        this.onVolumeChange(rms);
      }

      // Convert to PCM16
      const pcm16 = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        let s = Math.max(-1, Math.min(1, inputData[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }
      
      // Convert to base64
      const buffer = new Uint8Array(pcm16.buffer);
      let binary = '';
      for (let i = 0; i < buffer.byteLength; i++) {
        binary += String.fromCharCode(buffer[i]);
      }
      const base64 = btoa(binary);
      
      if (this.onAudioData) {
        this.onAudioData(base64);
      }
    };
    
    this.source.connect(this.processor);
    this.processor.connect(this.recordContext.destination);
  }

  playAudio(base64Data: string) {
    if (!this.playContext) return;
    
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    
    const pcm16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }
    
    const buffer = this.playContext.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    
    const source = this.playContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.playContext.destination);
    
    const currentTime = this.playContext.currentTime;
    if (this.nextPlayTime < currentTime) {
      this.nextPlayTime = currentTime;
    }
    
    source.start(this.nextPlayTime);
    this.nextPlayTime += buffer.duration;
  }

  stopAudio() {
    if (this.playContext) {
      this.playContext.close();
      this.playContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      this.nextPlayTime = 0;
    }
  }

  isCurrentlyPlaying(): boolean {
    if (!this.playContext) return false;
    return this.playContext.currentTime < this.nextPlayTime;
  }

  stop() {
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.recordContext) {
      this.recordContext.close();
      this.recordContext = null;
    }
    if (this.playContext) {
      this.playContext.close();
      this.playContext = null;
    }
  }
}
