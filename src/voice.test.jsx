// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import VoiceField, { interpretSpeech } from './VoiceField.jsx';

afterEach(() => { cleanup(); delete window.SpeechRecognition; localStorage.clear(); });

it('accepts spoken digits but rejects partial or ambiguous numeric words', () => {
  const number = <input type="number"/>;
  expect(interpretSpeech('one two three', number)).toBe('123');
  expect(interpretSpeech('१२३', number)).toBe('123');
  expect(interpretSpeech('one hundred', number)).toBeNull();
  expect(interpretSpeech('12/03/2027', <input type="date"/>)).toBeNull();
});
it('uses opt-in speech and updates only the matching field', () => {
  let instance;
  window.SpeechRecognition = class { constructor(){instance=this} start(){} stop(){} abort(){} };
  const onChange = vi.fn();
  render(<VoiceField label="Guest name"><input value="" onChange={onChange}/></VoiceField>);
  fireEvent.click(screen.getByRole('button', {name:'Voice input for Guest name'}));
  expect(instance.lang).toBe('en-IN');
  act(() => instance.onresult({results:[[{transcript:'Neha Verma'}]]}));
  expect(onChange).toHaveBeenCalledWith({target:{value:'Neha Verma'}});
  expect(screen.getByText(/Please review/)).toBeTruthy();
});
