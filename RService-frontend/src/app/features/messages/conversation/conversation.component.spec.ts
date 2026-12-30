import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../../core/services/demo-store.service';
import { ConversationComponent } from './conversation.component';

describe('ConversationComponent (S6)', () => {
  let store: DemoStoreService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'conv-direct-1' }) } },
        },
      ],
    }).compileComponents();

    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('renders the exact 5 quick replies and flags student absent when sending not-riding', async () => {
    const fixture = TestBed.createComponent(ConversationComponent);
    fixture.detectChanges();

    fixture.componentInstance.showQuickPopup.set(true);
    fixture.detectChanges();

    const popup = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="quick-reply-popup"]');
    expect(popup?.textContent).toContain('I will not be riding today.');
    expect(popup?.textContent).toContain('ETA?');
    expect(popup?.textContent).toContain('Service whereabouts?');
    expect(popup?.textContent).toContain('Please pick me up at _.');
    expect(popup?.textContent).toContain('Please deliver my belongings to my house.');

    const notRiding = fixture.componentInstance.quickReplies[0];
    await fixture.componentInstance.chooseQuickReply(notRiding);
    expect(store.getStudentDetails('u-student-1')?.isAbsentToday).toBe(true);
  });
});
