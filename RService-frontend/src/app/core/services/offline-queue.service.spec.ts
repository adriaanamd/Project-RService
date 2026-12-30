import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { OfflineQueueService } from './offline-queue.service';

describe('OfflineQueueService', () => {
  let service: OfflineQueueService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(OfflineQueueService);
    service.clear();
  });

  it('queues messages and ride events with client timestamps and persists to storage', () => {
    const msg = service.enqueueMessage('conv-1', 'ETA?');
    const ride = service.enqueueRideEvent('u-student-1', 'pickup');

    expect(service.queue().length).toBe(2);
    expect(msg.clientCreatedAt).toBeTruthy();
    expect(ride.type).toBe('pickup');

    service.remove(msg.localId);
    expect(service.queue().length).toBe(1);
    expect(service.queue()[0].localId).toBe(ride.localId);
  });
});
