import { Injectable, OnDestroy, signal } from '@angular/core';
import {
  AdminConsentRecord,
  AdminFeedbackRecord,
  AdminParentLinkRecord,
  AdminStats,
  AdminUpdateUserInput,
  AdminUserRecord,
  AuditLogEntry,
} from '../models/admin.model';
import { ChatMessage, ConversationSummary } from '../models/chat.model';
import { ServiceFeedback } from '../models/feedback.model';
import { LiveLocation } from '../models/location.model';
import { RideEvent, RideEventType } from '../models/ride.model';
import {
  AssignedDriverInfo,
  AssignedStudentItem,
  DriverDetails,
  ParentLinkStatus,
  ParentLinkView,
  SignupPayload,
  StudentDetails,
  UserProfile,
  UserRole,
} from '../models/user.model';
import { getInitials } from '../utils/initials.util';

interface StoredUser extends UserProfile {
  password: string;
}

interface StoredParentLink {
  id: string;
  studentId: string;
  parentId: string;
  status: ParentLinkStatus;
}

interface StoredConversation {
  id: string;
  driverId: string;
  type: 'service_group' | 'direct';
  memberIds: string[];
  title?: string;
}

interface StoredLocation {
  userId: string;
  lat: number;
  lng: number;
  accuracy: number;
  updatedAt: string;
  isActive: boolean;
}

interface StoredConsent {
  id: string;
  userId: string;
  type: 'data_privacy' | 'minor_guardian' | 'terms';
  isMinor: boolean;
  guardianName?: string | null;
  acceptedAt: string;
}

interface DemoDbState {
  users: StoredUser[];
  drivers: DriverDetails[];
  students: StudentDetails[];
  parentLinks: StoredParentLink[];
  locations: StoredLocation[];
  rideEvents: RideEvent[];
  conversations: StoredConversation[];
  messages: ChatMessage[];
  feedback: ServiceFeedback[];
  consents?: StoredConsent[];
  auditLogs: AuditLogEntry[];
  currentUserId: string | null;
}

const DEMO_DB_KEY = 'rservice_demo_db_v1';

function createInitialDb(): DemoDbState {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();

  const adminId = 'u-admin-1';
  const driverId = 'u-driver-1';
  const student1Id = 'u-student-1';
  const student2Id = 'u-student-2';
  const parentId = 'u-parent-1';

  return {
    users: [
      {
        id: adminId,
        email: 'admin@rservice.rshs3.edu.ph',
        password: 'RService2026!',
        role: 'admin',
        fullName: 'RService Coordinator',
        phone: '+63 917 000 0001',
        createdAt: iso(-86400000 * 30),
      },
      {
        id: driverId,
        email: 'juan.delacruz@rservice.rshs3.edu.ph',
        password: 'RService2026!',
        role: 'driver',
        fullName: 'Juan Dela Cruz',
        phone: '+63 917 555 0102',
        createdAt: iso(-86400000 * 20),
      },
      {
        id: student1Id,
        email: 'john.king@rservice.rshs3.edu.ph',
        password: 'RService2026!',
        role: 'student',
        fullName: 'John Andrei King',
        phone: '+63 917 555 0103',
        createdAt: iso(-86400000 * 15),
      },
      {
        id: student2Id,
        email: 'marianne.sylvia@rservice.rshs3.edu.ph',
        password: 'RService2026!',
        role: 'student',
        fullName: 'Marianne Sylvia',
        phone: '+63 917 555 0104',
        createdAt: iso(-86400000 * 14),
      },
      {
        id: parentId,
        email: 'parent.king@rservice.rshs3.edu.ph',
        password: 'RService2026!',
        role: 'parent',
        fullName: 'Elena King',
        phone: '+63 917 555 0105',
        createdAt: iso(-86400000 * 10),
      },
    ],
    drivers: [
      {
        userId: driverId,
        serviceCode: '2023-LPt6u-d',
        maxStudents: 7,
        plateNumber: 'NAA 4821',
        bodyNumber: 'RS-03',
        isSharingLocation: true,
      },
    ],
    students: [
      {
        userId: student1Id,
        driverId,
        gradeSection: 'Grade 12 - STEM A',
        userCode: 'LPt6uzEFCAW',
        anonId: 'RSHS-JAK01',
        isSharingLocation: true,
        isAbsentToday: false,
      },
      {
        userId: student2Id,
        driverId,
        gradeSection: 'Grade 11 - STEM B',
        userCode: 'MNS842KLQ9P',
        anonId: 'RSHS-MNS02',
        isSharingLocation: true,
        isAbsentToday: false,
      },
    ],
    parentLinks: [
      {
        id: 'pl-1',
        studentId: student1Id,
        parentId,
        status: 'approved',
      },
    ],
    locations: [
      {
        userId: driverId,
        lat: 14.8289,
        lng: 120.3147,
        accuracy: 8,
        updatedAt: iso(-12000),
        isActive: true,
      },
      {
        userId: student1Id,
        lat: 14.8264,
        lng: 120.3095,
        accuracy: 11,
        updatedAt: iso(-18000),
        isActive: true,
      },
      {
        userId: student2Id,
        lat: 14.8312,
        lng: 120.3018,
        accuracy: 10,
        updatedAt: iso(-25000),
        isActive: true,
      },
    ],
    rideEvents: [
      {
        id: 're-1',
        studentId: student1Id,
        studentName: 'John Andrei King',
        driverId,
        driverName: 'Juan Dela Cruz',
        type: 'pickup',
        note: 'Picked up at Rizal Hwy',
        createdAt: iso(-10800000),
      },
      {
        id: 're-2',
        studentId: student1Id,
        studentName: 'John Andrei King',
        driverId,
        driverName: 'Juan Dela Cruz',
        type: 'drop',
        note: 'Dropped off at RSHS III Gate',
        createdAt: iso(-7200000),
      },
      {
        id: 're-3',
        studentId: student2Id,
        studentName: 'Marianne Sylvia',
        driverId,
        driverName: 'Juan Dela Cruz',
        type: 'pickup',
        note: 'Picked up at Binictican',
        createdAt: iso(-6400000),
      },
    ],
    conversations: [
      {
        id: 'conv-group-1',
        driverId,
        type: 'service_group',
        memberIds: [driverId, student1Id, student2Id],
        title: 'Service',
      },
      {
        id: 'conv-direct-1',
        driverId,
        type: 'direct',
        memberIds: [driverId, student1Id],
      },
    ],
    messages: [
      {
        id: 'msg-1',
        conversationId: 'conv-group-1',
        senderId: driverId,
        senderName: 'Juan Dela Cruz',
        body: 'Good morning everyone! Departing Kalayaan gate in 10 minutes.',
        createdAt: iso(-5400000),
      },
      {
        id: 'msg-2',
        conversationId: 'conv-direct-1',
        senderId: student1Id,
        senderName: 'John Andrei King',
        body: '🙅 I will not be riding today.',
        createdAt: '2023-06-20T16:02:00+08:00',
      },
      {
        id: 'msg-3',
        conversationId: 'conv-direct-1',
        senderId: student1Id,
        senderName: 'John Andrei King',
        body: '⌚ ETA?',
        createdAt: '2023-06-20T16:02:10+08:00',
      },
    ],
    feedback: [
      {
        id: 'fb-1',
        studentId: student1Id,
        studentName: 'John Andrei King',
        driverId,
        comment: 'The drive is fine and smooth, I was able to sleep during the drive.',
        rating: 5,
        createdAt: iso(-86400000),
      },
    ],
    consents: [
      {
        id: 'con-1',
        userId: student1Id,
        type: 'minor_guardian',
        isMinor: true,
        guardianName: 'Elena King',
        acceptedAt: iso(-86400000 * 15),
      },
      {
        id: 'con-2',
        userId: student1Id,
        type: 'terms',
        isMinor: true,
        guardianName: 'Elena King',
        acceptedAt: iso(-86400000 * 15),
      },
      {
        id: 'con-3',
        userId: driverId,
        type: 'data_privacy',
        isMinor: false,
        guardianName: null,
        acceptedAt: iso(-86400000 * 20),
      },
      {
        id: 'con-4',
        userId: parentId,
        type: 'data_privacy',
        isMinor: false,
        guardianName: null,
        acceptedAt: iso(-86400000 * 10),
      },
    ],
    auditLogs: [
      {
        id: 'al-1',
        actorId: adminId,
        actorName: 'RService Coordinator',
        action: 'system.seeded',
        targetId: driverId,
        metadata: { serviceCode: '2023-LPt6u-d' },
        createdAt: iso(-86400000 * 5),
      },
    ],
    currentUserId: null,
  };
}

@Injectable({ providedIn: 'root' })
export class DemoStoreService implements OnDestroy {
  readonly state = signal<DemoDbState>(this.loadDb());
  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('rservice_demo_sync');
      this.channel.onmessage = () => {
        this.state.set(this.loadDb());
      };
    }
  }

  ngOnDestroy(): void {
    this.channel?.close();
    this.channel = null;
  }

  resetDemoData(): void {
    const fresh = createInitialDb();
    this.commit(fresh);
  }

  getCurrentUser(): UserProfile | null {
    const db = this.state();
    if (!db.currentUserId) return null;
    const found = db.users.find((u) => u.id === db.currentUserId);
    return found ? this.stripPassword(found) : null;
  }

  signIn(email: string, password: string): UserProfile {
    const db = this.state();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.password !== password) {
      throw new Error('Invalid email or password');
    }
    this.commit({ ...db, currentUserId: user.id });
    return this.stripPassword(user);
  }

  signOut(): void {
    const db = this.state();
    if (!db.currentUserId) return;
    const uid = db.currentUserId;
    const nextDrivers = db.drivers.map((d) =>
      d.userId === uid ? { ...d, isSharingLocation: false } : d,
    );
    const nextStudents = db.students.map((s) =>
      s.userId === uid ? { ...s, isSharingLocation: false } : s,
    );
    const nextLocations = db.locations.filter((l) => l.userId !== uid);
    this.commit({
      ...db,
      drivers: nextDrivers,
      students: nextStudents,
      locations: nextLocations,
      currentUserId: null,
    });
  }

  signUp(payload: SignupPayload): UserProfile {
    const db = this.state();
    const email = payload.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('An account with this email already exists');
    }

    const uid = `u-${payload.role}-${Date.now().toString(36)}`;
    const newUser: StoredUser = {
      id: uid,
      email,
      password: payload.password,
      role: payload.role,
      fullName: payload.fullName.trim(),
      createdAt: new Date().toISOString(),
    };

    const nextDrivers = [...db.drivers];
    const nextStudents = [...db.students];
    const nextParentLinks = [...db.parentLinks];
    const nextConversations = [...db.conversations];

    if (payload.role === 'driver') {
      const code = `2026-${Math.random().toString(36).slice(2, 7)}-d`;
      nextDrivers.push({
        userId: uid,
        serviceCode: code,
        maxStudents: 7,
        plateNumber: '',
        bodyNumber: '',
        isSharingLocation: false,
      });
      nextConversations.push({
        id: `conv-group-${uid}`,
        driverId: uid,
        type: 'service_group',
        memberIds: [uid],
        title: 'Service',
      });
    } else if (payload.role === 'student') {
      let driverId: string | null = null;
      const code = payload.serviceCode?.trim();
      if (code) {
        const drv = nextDrivers.find((d) => d.serviceCode.toLowerCase() === code.toLowerCase());
        if (!drv) throw new Error('Invalid Service Code');
        const currentCount = nextStudents.filter((s) => s.driverId === drv.userId).length;
        if (currentCount >= drv.maxStudents) {
          throw new Error('This service has reached maximum capacity');
        }
        driverId = drv.userId;
      }

      const userCode = `STU-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      nextStudents.push({
        userId: uid,
        driverId,
        gradeSection: payload.gradeSection?.trim() || 'Grade 10',
        userCode,
        anonId: `RSHS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        isSharingLocation: false,
        isAbsentToday: false,
      });

      if (driverId) {
        const grp = nextConversations.find((c) => c.driverId === driverId && c.type === 'service_group');
        if (grp && !grp.memberIds.includes(uid)) {
          grp.memberIds = [...grp.memberIds, uid];
        }
      }
    } else if (payload.role === 'parent') {
      const stuCode = payload.studentUserCode?.trim();
      if (stuCode) {
        const stu = nextStudents.find((s) => s.userCode.toLowerCase() === stuCode.toLowerCase());
        if (!stu) throw new Error('Student ID not found');
        nextParentLinks.push({
          id: `pl-${Date.now()}`,
          studentId: stu.userId,
          parentId: uid,
          status: 'pending',
        });
      }
    }

    const audit: AuditLogEntry = {
      id: `al-${Date.now()}`,
      actorId: uid,
      actorName: newUser.fullName,
      action: 'user.signup_completed',
      targetId: uid,
      metadata: { role: payload.role, isMinor: payload.isMinor },
      createdAt: new Date().toISOString(),
    };

    this.commit({
      ...db,
      users: [...db.users, newUser],
      drivers: nextDrivers,
      students: nextStudents,
      parentLinks: nextParentLinks,
      conversations: nextConversations,
      auditLogs: [audit, ...db.auditLogs],
      currentUserId: uid,
    });

    return this.stripPassword(newUser);
  }

  changePassword(userId: string, newPassword: string): void {
    const db = this.state();
    this.commit({
      ...db,
      users: db.users.map((u) => (u.id === userId ? { ...u, password: newPassword } : u)),
    });
  }

  deleteAccount(userId: string): void {
    const db = this.state();
    this.commit({
      ...db,
      users: db.users.filter((u) => u.id !== userId),
      drivers: db.drivers.filter((d) => d.userId !== userId),
      students: db.students
        .filter((s) => s.userId !== userId)
        .map((s) => (s.driverId === userId ? { ...s, driverId: null } : s)),
      parentLinks: db.parentLinks.filter((pl) => pl.studentId !== userId && pl.parentId !== userId),
      locations: db.locations.filter((l) => l.userId !== userId),
      currentUserId: db.currentUserId === userId ? null : db.currentUserId,
    });
  }

  getDriverDetails(userId: string): DriverDetails | null {
    return this.state().drivers.find((d) => d.userId === userId) ?? null;
  }

  getStudentDetails(userId: string): StudentDetails | null {
    return this.state().students.find((s) => s.userId === userId) ?? null;
  }

  updateDriverVehicle(userId: string, plateNumber: string, bodyNumber: string): void {
    const db = this.state();
    this.commit({
      ...db,
      drivers: db.drivers.map((d) =>
        d.userId === userId ? { ...d, plateNumber, bodyNumber } : d,
      ),
    });
  }

  getAssignedDriver(studentId: string): AssignedDriverInfo | null {
    const db = this.state();
    const stu = db.students.find((s) => s.userId === studentId);
    if (!stu?.driverId) return null;
    const drv = db.drivers.find((d) => d.userId === stu.driverId);
    const prof = db.users.find((u) => u.id === stu.driverId);
    if (!drv || !prof) return null;
    return {
      driverId: drv.userId,
      fullName: prof.fullName,
      phone: prof.phone,
      serviceCode: drv.serviceCode,
      plateNumber: drv.plateNumber,
      bodyNumber: drv.bodyNumber,
      maxStudents: drv.maxStudents,
      isSharingLocation: drv.isSharingLocation,
    };
  }

  getAssignedStudents(driverId: string): AssignedStudentItem[] {
    const db = this.state();
    return db.students
      .filter((s) => s.driverId === driverId)
      .map((s) => {
        const u = db.users.find((usr) => usr.id === s.userId);
        return {
          userId: s.userId,
          fullName: u?.fullName ?? 'Student',
          gradeSection: s.gradeSection,
          userCode: s.userCode,
          isSharingLocation: s.isSharingLocation,
          isAbsentToday: s.isAbsentToday,
        };
      });
  }

  joinService(studentId: string, serviceCode: string): AssignedDriverInfo {
    const db = this.state();
    const drv = db.drivers.find(
      (d) => d.serviceCode.toLowerCase() === serviceCode.trim().toLowerCase(),
    );
    if (!drv) throw new Error('Service Code not found');
    const assignedCount = db.students.filter(
      (s) => s.driverId === drv.userId && s.userId !== studentId,
    ).length;
    if (assignedCount >= drv.maxStudents) {
      throw new Error('This service has reached maximum capacity');
    }

    const nextStudents = db.students.map((s) =>
      s.userId === studentId ? { ...s, driverId: drv.userId } : s,
    );
    const nextConvs = db.conversations.map((c) =>
      c.driverId === drv.userId && c.type === 'service_group' && !c.memberIds.includes(studentId)
        ? { ...c, memberIds: [...c.memberIds, studentId] }
        : c,
    );

    this.commit({ ...db, students: nextStudents, conversations: nextConvs });
    return this.getAssignedDriver(studentId)!;
  }

  leaveService(studentId: string): void {
    const db = this.state();
    const stu = db.students.find((s) => s.userId === studentId);
    const prevDriverId = stu?.driverId;
    this.commit({
      ...db,
      students: db.students.map((s) =>
        s.userId === studentId
          ? { ...s, driverId: null, isSharingLocation: false, isAbsentToday: false }
          : s,
      ),
      locations: db.locations.filter((l) => l.userId !== studentId),
      conversations: db.conversations.map((c) =>
        c.driverId === prevDriverId
          ? { ...c, memberIds: c.memberIds.filter((m) => m !== studentId) }
          : c,
      ),
    });
  }

  getParentLinksForParent(parentId: string): ParentLinkView[] {
    const db = this.state();
    return db.parentLinks
      .filter((pl) => pl.parentId === parentId)
      .map((pl) => this.hydrateParentLink(db, pl));
  }

  getParentLinksForStudent(studentId: string): ParentLinkView[] {
    const db = this.state();
    return db.parentLinks
      .filter((pl) => pl.studentId === studentId)
      .map((pl) => this.hydrateParentLink(db, pl));
  }

  requestParentLink(parentId: string, userCode: string): void {
    const db = this.state();
    const stu = db.students.find((s) => s.userCode.toLowerCase() === userCode.trim().toLowerCase());
    if (!stu) throw new Error('Student ID not found');
    const existing = db.parentLinks.find(
      (pl) => pl.studentId === stu.userId && pl.parentId === parentId,
    );
    if (existing) {
      this.commit({
        ...db,
        parentLinks: db.parentLinks.map((pl) =>
          pl.id === existing.id ? { ...pl, status: 'pending' } : pl,
        ),
      });
      return;
    }
    this.commit({
      ...db,
      parentLinks: [
        ...db.parentLinks,
        { id: `pl-${Date.now()}`, studentId: stu.userId, parentId, status: 'pending' },
      ],
    });
  }

  respondParentLink(linkId: string, decision: 'approved' | 'rejected'): void {
    const db = this.state();
    this.commit({
      ...db,
      parentLinks: db.parentLinks.map((pl) =>
        pl.id === linkId ? { ...pl, status: decision } : pl,
      ),
    });
  }

  toggleLocationSharing(userId: string, enabled: boolean): void {
    const db = this.state();
    const user = db.users.find((u) => u.id === userId);
    if (!user) return;
    const nextDrivers =
      user.role === 'driver'
        ? db.drivers.map((d) => (d.userId === userId ? { ...d, isSharingLocation: enabled } : d))
        : db.drivers;
    const nextStudents =
      user.role === 'student'
        ? db.students.map((s) => (s.userId === userId ? { ...s, isSharingLocation: enabled } : s))
        : db.students;
    const nextLocations = enabled
      ? db.locations
      : db.locations.filter((l) => l.userId !== userId);

    this.commit({
      ...db,
      drivers: nextDrivers,
      students: nextStudents,
      locations: nextLocations,
    });
  }

  upsertLocation(userId: string, lat: number, lng: number, accuracy = 10): void {
    const db = this.state();
    const now = new Date().toISOString();
    const existing = db.locations.some((l) => l.userId === userId);
    const nextLocations = existing
      ? db.locations.map((l) =>
          l.userId === userId ? { ...l, lat, lng, accuracy, updatedAt: now, isActive: true } : l,
        )
      : [...db.locations, { userId, lat, lng, accuracy, updatedAt: now, isActive: true }];

    this.commit({ ...db, locations: nextLocations });
  }

  getVisibleLocations(viewerId: string): LiveLocation[] {
    const db = this.state();
    const viewer = db.users.find((u) => u.id === viewerId);
    if (!viewer) return [];

    const allowedIds = new Set<string>();
    const fallbackDriverForChild = new Map<string, string>();

    if (viewer.role === 'student') {
      const stu = db.students.find((s) => s.userId === viewerId);
      if (stu?.driverId) allowedIds.add(stu.driverId);
    } else if (viewer.role === 'driver') {
      allowedIds.add(viewerId);
      db.students.filter((s) => s.driverId === viewerId).forEach((s) => allowedIds.add(s.userId));
    } else if (viewer.role === 'parent') {
      db.parentLinks
        .filter((pl) => pl.parentId === viewerId && pl.status === 'approved')
        .forEach((pl) => {
          const hasChildLoc = db.locations.some((l) => l.userId === pl.studentId);
          if (hasChildLoc) {
            allowedIds.add(pl.studentId);
          } else {
            const stu = db.students.find((s) => s.userId === pl.studentId);
            if (stu?.driverId) {
              allowedIds.add(stu.driverId);
              const childUser = db.users.find((u) => u.id === pl.studentId);
              fallbackDriverForChild.set(stu.driverId, childUser?.fullName ?? 'Child');
            }
          }
        });
    } else if (viewer.role === 'admin') {
      db.drivers.forEach((d) => allowedIds.add(d.userId));
    }

    return db.locations
      .filter((loc) => allowedIds.has(loc.userId))
      .map((loc) => {
        const usr = db.users.find((u) => u.id === loc.userId);
        const fullName = usr?.fullName ?? 'RService User';
        const childName = fallbackDriverForChild.get(loc.userId);
        return {
          userId: loc.userId,
          fullName,
          initials: getInitials(fullName),
          role: usr?.role ?? 'student',
          lat: loc.lat,
          lng: loc.lng,
          accuracy: loc.accuracy,
          updatedAt: loc.updatedAt,
          isActive: loc.isActive,
          isFallbackDriver: Boolean(childName),
          subtitle: childName ? `Driver location (fallback for ${childName})` : undefined,
        };
      });
  }

  getConversations(userId: string): ConversationSummary[] {
    const db = this.state();
    return db.conversations
      .filter((c) => c.memberIds.includes(userId))
      .map((c) => {
        const convMsgs = db.messages.filter((m) => m.conversationId === c.id);
        const last = convMsgs[convMsgs.length - 1];
        if (c.type === 'service_group') {
          return {
            id: c.id,
            driverId: c.driverId,
            type: 'service_group',
            title: 'Service',
            subtitle: 'Service Chat',
            lastMessage: last?.body,
            lastMessageAt: last?.createdAt,
            unreadCount: 0,
          };
        }
        const peerId = c.memberIds.find((m) => m !== userId) ?? userId;
        const peer = db.users.find((u) => u.id === peerId);
        const prefix = peer?.role === 'driver' ? 'Driver: ' : '';
        return {
          id: c.id,
          driverId: c.driverId,
          type: 'direct',
          title: `${prefix}${peer?.fullName ?? 'Member'}`,
          peerUserId: peerId,
          lastMessage: last?.body,
          lastMessageAt: last?.createdAt,
          unreadCount: 0,
        };
      });
  }

  ensureDirectConversation(userId: string, otherUserId: string): string {
    const db = this.state();
    const existing = db.conversations.find(
      (c) =>
        c.type === 'direct' &&
        c.memberIds.includes(userId) &&
        c.memberIds.includes(otherUserId),
    );
    if (existing) return existing.id;

    const u1 = db.users.find((u) => u.id === userId);
    const driverId = u1?.role === 'driver' ? userId : otherUserId;
    const conv: StoredConversation = {
      id: `conv-direct-${Date.now()}`,
      driverId,
      type: 'direct',
      memberIds: [userId, otherUserId],
    };
    this.commit({ ...db, conversations: [...db.conversations, conv] });
    return conv.id;
  }

  getMessages(conversationId: string): ChatMessage[] {
    return this.state().messages.filter((m) => m.conversationId === conversationId);
  }

  sendMessage(conversationId: string, senderId: string, body: string, createdAt?: string): ChatMessage {
    const db = this.state();
    const sender = db.users.find((u) => u.id === senderId);
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId,
      senderId,
      senderName: sender?.fullName ?? 'User',
      body: body.trim(),
      createdAt: createdAt ?? new Date().toISOString(),
    };
    this.commit({ ...db, messages: [...db.messages, msg] });
    return msg;
  }

  markRideEvent(
    actorId: string,
    studentId: string,
    type: RideEventType,
    note?: string,
    createdAt?: string,
  ): RideEvent {
    const db = this.state();
    const stu = db.students.find((s) => s.userId === studentId);
    if (!stu?.driverId) throw new Error('Student is not assigned to a service');
    const stuUser = db.users.find((u) => u.id === studentId);
    const drvUser = db.users.find((u) => u.id === stu.driverId);

    const nextStudents = db.students.map((s) => {
      if (s.userId !== studentId) return s;
      if (type === 'absent') {
        return { ...s, isAbsentToday: true, absentDate: new Date().toISOString().slice(0, 10) };
      }
      if (type === 'pickup') {
        return { ...s, isAbsentToday: false };
      }
      return s;
    });

    const evt: RideEvent = {
      id: `re-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      studentId,
      studentName: stuUser?.fullName ?? 'Student',
      driverId: stu.driverId,
      driverName: drvUser?.fullName ?? 'Driver',
      type,
      note,
      createdAt: createdAt ?? new Date().toISOString(),
    };

    this.commit({
      ...db,
      students: nextStudents,
      rideEvents: [evt, ...db.rideEvents],
    });
    return evt;
  }

  getRideEventsForUser(userId: string): RideEvent[] {
    const db = this.state();
    const user = db.users.find((u) => u.id === userId);
    if (!user) return [];

    if (user.role === 'student') {
      return db.rideEvents.filter((e) => e.studentId === userId);
    }
    if (user.role === 'driver') {
      return db.rideEvents.filter((e) => e.driverId === userId);
    }
    if (user.role === 'parent') {
      const childIds = new Set(
        db.parentLinks
          .filter((pl) => pl.parentId === userId && pl.status === 'approved')
          .map((pl) => pl.studentId),
      );
      return db.rideEvents.filter((e) => childIds.has(e.studentId));
    }
    return db.rideEvents;
  }

  getFeedbackForDriver(driverId: string): ServiceFeedback[] {
    return this.state().feedback.filter((f) => f.driverId === driverId);
  }

  submitFeedback(studentId: string, driverId: string, comment: string, rating?: number): ServiceFeedback {
    const db = this.state();
    const student = db.users.find((u) => u.id === studentId);
    const fb: ServiceFeedback = {
      id: `fb-${Date.now()}`,
      studentId,
      studentName: student?.fullName ?? 'Student',
      driverId,
      comment: comment.trim(),
      rating: rating ?? null,
      createdAt: new Date().toISOString(),
    };
    this.commit({ ...db, feedback: [fb, ...db.feedback] });
    return fb;
  }

  // Admin Methods
  getAdminStats(): AdminStats {
    const db = this.state();
    const today = new Date().toISOString().slice(0, 10);
    return {
      totalUsers: db.users.length,
      students: db.students.length,
      drivers: db.drivers.length,
      parents: db.users.filter((u) => u.role === 'parent').length,
      assignedStudents: db.students.filter((s) => Boolean(s.driverId)).length,
      activeDriversSharing: db.drivers.filter((d) => d.isSharingLocation).length,
      rideEventsToday: db.rideEvents.filter((e) => e.createdAt.startsWith(today)).length,
      pendingParentLinks: db.parentLinks.filter((pl) => pl.status === 'pending').length,
    };
  }

  getAdminUsers(): AdminUserRecord[] {
    const db = this.state();
    return db.users.map((u) => {
      const drv = db.drivers.find((d) => d.userId === u.id);
      const stu = db.students.find((s) => s.userId === u.id);
      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        phone: u.phone ?? null,
        createdAt: u.createdAt,
        serviceCode: drv?.serviceCode ?? null,
        maxStudents: drv?.maxStudents ?? null,
        plateNumber: drv?.plateNumber ?? null,
        bodyNumber: drv?.bodyNumber ?? null,
        isSharingLocation: drv?.isSharingLocation ?? stu?.isSharingLocation ?? false,
        driverId: stu?.driverId ?? null,
        gradeSection: stu?.gradeSection ?? null,
        userCode: stu?.userCode ?? null,
        anonId: stu?.anonId ?? null,
        isAbsentToday: stu?.isAbsentToday ?? false,
      };
    });
  }

  adminUpdateUser(input: AdminUpdateUserInput): void {
    const db = this.state();
    const target = db.users.find((u) => u.id === input.userId);
    if (!target) throw new Error('User not found');

    const nextUsers = db.users.map((u) =>
      u.id === input.userId
        ? {
            ...u,
            fullName: input.fullName?.trim() || u.fullName,
            phone: input.phone !== undefined ? input.phone.trim() || null : u.phone,
          }
        : u,
    );

    const nextDrivers =
      target.role === 'driver'
        ? db.drivers.map((d) =>
            d.userId === input.userId
              ? {
                  ...d,
                  plateNumber:
                    input.plateNumber !== undefined ? input.plateNumber.trim() || null : d.plateNumber,
                  bodyNumber:
                    input.bodyNumber !== undefined ? input.bodyNumber.trim() || null : d.bodyNumber,
                }
              : d,
          )
        : db.drivers;

    const nextStudents =
      target.role === 'student'
        ? db.students.map((s) =>
            s.userId === input.userId
              ? {
                  ...s,
                  gradeSection:
                    input.gradeSection !== undefined ? input.gradeSection.trim() : s.gradeSection,
                }
              : s,
          )
        : db.students;

    this.commit({
      ...db,
      users: nextUsers,
      drivers: nextDrivers,
      students: nextStudents,
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: 'admin.user_updated',
          targetId: input.userId,
          metadata: { fullName: input.fullName },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  adminDeleteUser(userId: string): void {
    const db = this.state();
    if (userId === db.currentUserId) {
      throw new Error('Cannot delete active admin account');
    }
    const target = db.users.find((u) => u.id === userId);
    if (!target) throw new Error('User not found');

    this.commit({
      ...db,
      users: db.users.filter((u) => u.id !== userId),
      drivers: db.drivers.filter((d) => d.userId !== userId),
      students: db.students
        .filter((s) => s.userId !== userId)
        .map((s) => (s.driverId === userId ? { ...s, driverId: null } : s)),
      parentLinks: db.parentLinks.filter((pl) => pl.studentId !== userId && pl.parentId !== userId),
      locations: db.locations.filter((l) => l.userId !== userId),
      conversations: db.conversations
        .filter((c) => c.driverId !== userId)
        .map((c) => ({ ...c, memberIds: c.memberIds.filter((id) => id !== userId) })),
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: 'admin.user_deleted',
          targetId: userId,
          metadata: { fullName: target.fullName, role: target.role },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  adminGetParentLinks(): AdminParentLinkRecord[] {
    const db = this.state();
    return db.parentLinks.map((pl) => {
      const stu = db.students.find((s) => s.userId === pl.studentId);
      const stuUser = db.users.find((u) => u.id === pl.studentId);
      const parUser = db.users.find((u) => u.id === pl.parentId);
      const drvUser = stu?.driverId ? db.users.find((u) => u.id === stu.driverId) : null;
      return {
        id: pl.id,
        studentId: pl.studentId,
        studentName: stuUser?.fullName ?? 'Student',
        gradeSection: stu?.gradeSection ?? '',
        userCode: stu?.userCode ?? '',
        parentId: pl.parentId,
        parentName: parUser?.fullName ?? 'Parent',
        driverName: drvUser?.fullName ?? null,
        status: pl.status,
      };
    });
  }

  adminRespondParentLink(linkId: string, decision: 'approved' | 'rejected'): void {
    const db = this.state();
    const link = db.parentLinks.find((pl) => pl.id === linkId);
    if (!link) throw new Error('Parent link request not found');
    this.commit({
      ...db,
      parentLinks: db.parentLinks.map((pl) =>
        pl.id === linkId ? { ...pl, status: decision } : pl,
      ),
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: `parent.link_${decision}`,
          targetId: link.parentId,
          metadata: { student_id: link.studentId },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  adminGetRideEvents(): RideEvent[] {
    return this.state().rideEvents;
  }

  adminGetFeedback(): AdminFeedbackRecord[] {
    const db = this.state();
    return db.feedback.map((f) => {
      const drv = db.users.find((u) => u.id === f.driverId);
      return {
        id: f.id,
        studentId: f.studentId,
        studentName: f.studentName,
        driverId: f.driverId,
        driverName: drv?.fullName ?? 'Driver',
        comment: f.comment,
        rating: f.rating ?? null,
        createdAt: f.createdAt,
      };
    });
  }

  adminGetConsents(): AdminConsentRecord[] {
    const db = this.state();
    const consents = db.consents ?? [];
    return consents.map((c) => {
      const usr = db.users.find((u) => u.id === c.userId);
      return {
        id: c.id,
        userId: c.userId,
        userName: usr?.fullName ?? 'User',
        userRole: usr?.role ?? 'student',
        type: c.type,
        isMinor: c.isMinor,
        guardianName: c.guardianName ?? null,
        acceptedAt: c.acceptedAt,
      };
    });
  }

  adminSetCapacity(driverId: string, maxStudents: number): void {
    const db = this.state();
    if (maxStudents < 1 || maxStudents > 50) throw new Error('Capacity must be 1–50');
    this.commit({
      ...db,
      drivers: db.drivers.map((d) => (d.userId === driverId ? { ...d, maxStudents } : d)),
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: 'admin.set_capacity',
          targetId: driverId,
          metadata: { maxStudents },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  adminAssignStudent(studentId: string, driverId: string | null): void {
    const db = this.state();
    if (driverId) {
      const drv = db.drivers.find((d) => d.userId === driverId);
      if (!drv) throw new Error('Driver not found');
      const count = db.students.filter(
        (s) => s.driverId === driverId && s.userId !== studentId,
      ).length;
      if (count >= drv.maxStudents) {
        throw new Error(`Driver has reached max capacity (${drv.maxStudents})`);
      }
    }
    this.commit({
      ...db,
      students: db.students.map((s) => (s.userId === studentId ? { ...s, driverId } : s)),
      conversations: db.conversations.map((c) => {
        if (c.type !== 'service_group') return c;
        const filtered = c.memberIds.filter((id) => id !== studentId);
        return c.driverId === driverId ? { ...c, memberIds: [...filtered, studentId] } : { ...c, memberIds: filtered };
      }),
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: 'admin.assign_student',
          targetId: studentId,
          metadata: { driverId },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  adminCreateUser(input: {
    email: string;
    fullName: string;
    password: string;
    role: UserRole;
    gradeSection?: string;
    maxStudents?: number;
  }): void {
    const db = this.state();
    if (db.users.some((u) => u.email.toLowerCase() === input.email.trim().toLowerCase())) {
      throw new Error('Email already registered');
    }
    const uid = `u-${input.role}-${Date.now().toString(36)}`;
    const newUser: StoredUser = {
      id: uid,
      email: input.email.trim().toLowerCase(),
      password: input.password,
      role: input.role,
      fullName: input.fullName.trim(),
      createdAt: new Date().toISOString(),
    };
    const nextDrivers = [...db.drivers];
    const nextStudents = [...db.students];
    const nextConvs = [...db.conversations];
    if (input.role === 'driver') {
      nextDrivers.push({
        userId: uid,
        serviceCode: `2026-${Math.random().toString(36).slice(2, 7)}-d`,
        maxStudents: input.maxStudents ?? 7,
        isSharingLocation: false,
      });
      nextConvs.push({
        id: `conv-group-${uid}`,
        driverId: uid,
        type: 'service_group',
        memberIds: [uid],
        title: 'Service',
      });
    } else if (input.role === 'student') {
      nextStudents.push({
        userId: uid,
        driverId: null,
        gradeSection: input.gradeSection ?? 'Grade 10',
        userCode: `STU-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        anonId: `RSHS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        isSharingLocation: false,
        isAbsentToday: false,
      });
    }

    this.commit({
      ...db,
      users: [...db.users, newUser],
      drivers: nextDrivers,
      students: nextStudents,
      conversations: nextConvs,
      auditLogs: [
        {
          id: `al-${Date.now()}`,
          actorId: db.currentUserId,
          actorName: 'Admin',
          action: 'admin.user_created',
          targetId: uid,
          metadata: { role: input.role },
          createdAt: new Date().toISOString(),
        },
        ...db.auditLogs,
      ],
    });
  }

  getAuditLogs(): AuditLogEntry[] {
    const db = this.state();
    return db.auditLogs.map((log) => {
      const actor = log.actorId ? db.users.find((u) => u.id === log.actorId) : null;
      const target = log.targetId ? db.users.find((u) => u.id === log.targetId) : null;
      return {
        ...log,
        actorName: log.actorName || actor?.fullName || 'System',
        targetName: target?.fullName ?? undefined,
      };
    });
  }

  private hydrateParentLink(db: DemoDbState, pl: StoredParentLink): ParentLinkView {
    const stu = db.students.find((s) => s.userId === pl.studentId);
    const stuUser = db.users.find((u) => u.id === pl.studentId);
    const parUser = db.users.find((u) => u.id === pl.parentId);
    const drv = stu?.driverId ? db.drivers.find((d) => d.userId === stu.driverId) : null;
    const drvUser = stu?.driverId ? db.users.find((u) => u.id === stu.driverId) : null;
    return {
      linkId: pl.id,
      studentId: pl.studentId,
      parentId: pl.parentId,
      studentName: stuUser?.fullName ?? 'Student',
      parentName: parUser?.fullName ?? 'Parent',
      gradeSection: stu?.gradeSection ?? '',
      userCode: stu?.userCode ?? '',
      status: pl.status,
      isSharingLocation: stu?.isSharingLocation ?? false,
      isAbsentToday: stu?.isAbsentToday ?? false,
      driverId: stu?.driverId ?? null,
      driverName: drvUser?.fullName ?? null,
      driverPlate: drv?.plateNumber ?? null,
      driverBody: drv?.bodyNumber ?? null,
    };
  }

  private stripPassword(user: StoredUser): UserProfile {
    const { password: _pw, ...profile } = user;
    return profile;
  }

  private commit(next: DemoDbState): void {
    this.state.set(next);
    try {
      localStorage.setItem(DEMO_DB_KEY, JSON.stringify(next));
      this.channel?.postMessage({ type: 'sync' });
    } catch {
      // Ignore storage failures
    }
  }

  private loadDb(): DemoDbState {
    try {
      const raw = localStorage.getItem(DEMO_DB_KEY);
      if (raw) return JSON.parse(raw) as DemoDbState;
    } catch {
      // Fallback to fresh seed
    }
    const seed = createInitialDb();
    try {
      localStorage.setItem(DEMO_DB_KEY, JSON.stringify(seed));
    } catch {
      // Ignore storage failures
    }
    return seed;
  }
}
