import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { BottomNavComponent } from './bottom-nav.component';

describe('BottomNavComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [BottomNavComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders all 4 Capstone navigation tabs', () => {
    const fixture = TestBed.createComponent(BottomNavComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="nav-map"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="nav-messages"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="nav-transactions"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="nav-settings"]')).toBeTruthy();
  });
});
