import { useState } from 'react';
import { Modal, SpongySwitch, Tabs } from '../ui/index.js';
import { useRewards } from '../../context/RewardContext.jsx';
import { audioManager } from '../../services/audioManager.js';
import { saveUserPreferences } from '../../services/gamePlatformClient.js';

export function GameSettingsSheet({ open, onClose, controlMode, onChangeControlMode }) {
  const { state, updateSetting } = useRewards();
  const [audioPrefs, setAudioPrefs] = useState(() => audioManager.getPrefs());
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem('rp_language_v1') || 'en';
    } catch {
      return 'en';
    }
  });

  const handleAudioToggle = (key) => {
    audioManager.unlockFromGesture();
    const next = audioManager.setPrefs({ [key]: !audioPrefs[key] });
    setAudioPrefs(next);
    if (key === 'effects' && next.effects) audioManager.play('tap');
    saveUserPreferences({
      musicEnabled: next.music,
      effectsEnabled: next.effects,
      vibrationEnabled: next.vibration,
      language,
    }).catch(() => {});
  };

  const handleMotionToggle = () => {
    const nextAnim = state.settings?.animations === false;
    updateSetting('animations', nextAnim);
  };

  const handleLangChange = (val) => {
    setLanguage(val);
    try {
      localStorage.setItem('rp_language_v1', val);
    } catch {
      // ignore
    }
    saveUserPreferences({
      musicEnabled: audioPrefs.music,
      effectsEnabled: audioPrefs.effects,
      vibrationEnabled: audioPrefs.vibration,
      language: val,
    }).catch(() => {});
  };

  return (
    <Modal open={open} onClose={onClose} title="Game Settings">
      <div className="col" style={{ gap: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Music</div>
            <div className="rp-caption">Looping background soundtrack</div>
          </div>
          <SpongySwitch checked={audioPrefs.music} onChange={() => handleAudioToggle('music')} />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Sound Effects</div>
            <div className="rp-caption">Actions, combos, and reward cues</div>
          </div>
          <SpongySwitch checked={audioPrefs.effects} onChange={() => handleAudioToggle('effects')} />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Vibration</div>
            <div className="rp-caption">Subtle haptic feedback</div>
          </div>
          <SpongySwitch checked={audioPrefs.vibration} onChange={() => handleAudioToggle('vibration')} />
        </div>

        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Reduced Motion</div>
            <div className="rp-caption">Simplify animations and camera shakes</div>
          </div>
          <SpongySwitch
            checked={state.settings?.animations === false}
            onChange={handleMotionToggle}
          />
        </div>

        {onChangeControlMode && (
          <div className="col" style={{ gap: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>Controls</div>
            <Tabs
              items={[
                { id: 'swipe', label: 'Swipe' },
                { id: 'joystick', label: 'Joystick' },
              ]}
              value={controlMode || 'swipe'}
              onChange={onChangeControlMode}
              ariaLabel="Control style"
            />
          </div>
        )}

        <div className="col" style={{ gap: 6 }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>Language</div>
          <Tabs
            items={[
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'Hindi' },
            ]}
            value={language}
            onChange={handleLangChange}
            ariaLabel="Game language"
          />
        </div>
      </div>
    </Modal>
  );
}
