import { describe, expect, it } from 'vitest';
import { guidanceForFeed } from './feedGuidance';

describe('feed guidance', () => {
	it('suggests a conservative cap for concentrated protein feeds', () => {
		expect(guidanceForFeed({ Title: 'Σογιάλευρο', CrudeProtein: 440 } as any).max).toBe(30);
	});
	it('suggests a low cap for mineral supplements', () => {
		expect(guidanceForFeed({ Title: 'Αλάτι' } as any).max).toBe(5);
	});
	it('keeps ordinary feeds below full replacement', () => {
		expect(guidanceForFeed({ Title: 'Καλαμπόκι', CrudeProtein: 90 } as any).max).toBe(60);
	});
});
