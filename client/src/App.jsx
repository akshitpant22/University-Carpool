import React, { useState, useEffect, useCallback, useRef } from 'react';
import { socket, connectSocket } from './socket';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './services/api';
import AppShell from './components/AppShell';
import ToastStack from './components/ToastStack';
import ActiveRideBar from './components/ActiveRideBar';
import RideSettlementModal from './components/RideSettlementModal';
import ChatDrawer from './components/ChatDrawer';
import LiveGpsDrawer from './components/LiveGpsDrawer';
import AuthVerificationPage from './pages/AuthVerificationPage';
import HomePage from './pages/HomePage';
import RiderPage from './pages/RiderPage';
import DriverPage from './pages/DriverPage';
import ProfileNotificationsPage from './pages/ProfileNotificationsPage';
import AdminPage from './pages/AdminPage';

function CarpoolWorkspace() {
  const { user, profile, session, loading, passwordRecoveryMode, logout, refreshProfile } = useAuth();

  const [activePage, setActivePage] = useState('home');
  const [riderTab, setRiderTab] = useState('find');
  const [driverTab, setDriverTab] = useState('offer');
  const [profileFocus, setProfileFocus] = useState(null);

  const [notifications, setNotifications] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [myRides, setMyRides] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  const [toasts, setToasts] = useState([]);
  const [settlementRideId, setSettlementRideId] = useState(null);
  const [chatTarget, setChatTarget] = useState(null);
  const [trackTarget, setTrackTarget] = useState(null);

  const pushToast = useCallback((title, body = '', variant = 'info', onClick = null) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, title, body, variant, onClick }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get('/notifications');
      if (res.success) setNotifications(res.data?.notifications || []);
    } catch {  }
  }, []);

  const fetchMyRequests = useCallback(async () => {
    try {
      const res = await api.get('/requests/mine');
      if (res.success) setMyRequests(res.data?.requests || []);
    } catch {  }
  }, []);

  const fetchIncomingRequests = useCallback(async () => {
    try {
      const res = await api.get('/requests/incoming');
      if (res.success) setIncomingRequests(res.data?.requests || []);
    } catch {  }
  }, []);

  const fetchMyRides = useCallback(async () => {
    try {
      const res = await api.get('/rides/mine');
      if (res.success) setMyRides(res.data?.rides || []);
    } catch {  }
  }, []);

  const fetchVehicles = useCallback(async () => {
    try {
      const res = await api.get('/vehicles/mine');
      if (res.success) setVehicles(res.data?.vehicles || []);
    } catch {  }
  }, []);

  const refreshAllData = useCallback(() => {
    fetchNotifications();
    fetchMyRequests();
    fetchIncomingRequests();
    fetchMyRides();
    fetchVehicles();
  }, [fetchNotifications, fetchMyRequests, fetchIncomingRequests, fetchMyRides, fetchVehicles]);

  useEffect(() => {
    const accessToken = session?.access_token;

    if (!user?.id || !accessToken) {
      socket.disconnect();
      setNotifications([]);
      setMyRequests([]);
      setIncomingRequests([]);
      setMyRides([]);
      setVehicles([]);
      return;
    }

    refreshAllData();

    const handleConnect = () => {
      refreshAllData();
    };

    const handleNewNotification = (notification) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notification.id)) return prev;
        return [notification, ...prev];
      });
      pushToast(
        notification.title || 'Notification',
        notification.body || '',
        'info',
        () => notificationClickRef.current(notification)
      );
      fetchMyRequests();
      fetchIncomingRequests();
      fetchMyRides();
    };

    const handleRequestResponded = () => {
      fetchMyRequests();
    };

    const handleAutoCancelled = () => {
      fetchIncomingRequests();
      fetchMyRides();
    };

    const handleRideCancelled = (data) => {
      pushToast('Ride Cancelled', data?.message || 'A driver cancelled their ride.', 'warning');
      fetchMyRequests();
      fetchNotifications();
    };

    const handleRideDeparted = () => {
      fetchMyRequests();
      fetchMyRides();
    };

    const handleDriverArrived = () => {
      fetchMyRequests();
    };

    const handleNoShowFlagged = () => {
      fetchMyRequests();
      if (refreshProfile) refreshProfile();
    };

    const handleRideCompleted = (data) => {
      if (data?.rideId) {
        setSettlementRideId(data.rideId);
      }
      fetchMyRequests();
      fetchMyRides();
      fetchNotifications();
      if (refreshProfile) refreshProfile();
    };

    const handleVerificationUpdated = () => {
      if (refreshProfile) refreshProfile();
      fetchNotifications();
    };

    socket.on('connect', handleConnect);
    socket.on('new_notification', handleNewNotification);
    socket.on('request_responded', handleRequestResponded);
    socket.on('request_auto_cancelled', handleAutoCancelled);
    socket.on('ride_cancelled', handleRideCancelled);
    socket.on('ride_departed', handleRideDeparted);
    socket.on('driver_arrived', handleDriverArrived);
    socket.on('no_show_flagged', handleNoShowFlagged);
    socket.on('ride_completed', handleRideCompleted);
    socket.on('verification_updated', handleVerificationUpdated);

    connectSocket(accessToken);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('new_notification', handleNewNotification);
      socket.off('request_responded', handleRequestResponded);
      socket.off('request_auto_cancelled', handleAutoCancelled);
      socket.off('ride_cancelled', handleRideCancelled);
      socket.off('ride_departed', handleRideDeparted);
      socket.off('driver_arrived', handleDriverArrived);
      socket.off('no_show_flagged', handleNoShowFlagged);
      socket.off('ride_completed', handleRideCompleted);
      socket.off('verification_updated', handleVerificationUpdated);
      socket.disconnect();
    };
  }, [user?.id, session?.access_token]);

  const handleNavigate = (page, sub) => {
    setActivePage(page);
    if (page === 'rider' && sub) setRiderTab(sub);
    if (page === 'driver' && sub) setDriverTab(sub);
    if (page === 'profile') {
      setProfileFocus(sub === 'notifications' || sub === 'reviews' ? sub : null);
    } else {
      setProfileFocus(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkNotificationRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
    } catch {  }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      pushToast('Notifications Updated', 'All notifications marked as read.');
    } catch {  }
  };

  const handleDeleteNotification = async (notificationId) => {
    try {
      await api.delete(`/notifications/${notificationId}`);
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    } catch (err) {
      pushToast('Clear Failed', err.message || 'Unable to remove notification.', 'error');
    }
  };

  const handleClearAllNotifications = async () => {
    try {
      await api.delete('/notifications');
      setNotifications([]);
      pushToast('Inbox Cleared', 'All notifications cleared.');
    } catch (err) {
      pushToast('Clear Failed', err.message || 'Unable to clear notifications.', 'error');
    }
  };

  const openLiveTrackForTrip = useCallback((trip) => {
    if (!trip) return;
    setTrackTarget({
      rideId: trip.ride_id,
      driverName: trip.driver?.name,
      rideLabel: trip.ride?.origin_address_text,
      arrivedAt: trip.arrived_at
    });
  }, []);

  const handleNotificationClick = useCallback((n) => {
    if (!n) return;
    if (!n.is_read && n.id) {
      handleMarkNotificationRead(n.id);
    }

    const title = String(n.title || '').toLowerCase();
    const type = String(n.type || 'general');
    const rideId = n.related_ride_id;

    if (title.includes('new ride request') || title.includes('request withdrawn')) {
      handleNavigate('driver', 'incoming');
      return;
    }

    if (title.includes('rating received')) {
      handleNavigate('profile', 'reviews');
      return;
    }

    if (title.includes('student id verified') || title.includes('student id verification rejected')) {
      handleNavigate('auth');
      return;
    }

    if (type === 'ride_completed' || title.includes('ride completed')) {
      handleNavigate('rider', 'trips');
      if (rideId) setSettlementRideId(rideId);
      return;
    }

    if (type === 'ride_departed' || title.includes('departed') || title.includes('arrived')) {
      handleNavigate('rider', 'trips');
      const trip = myRequests.find((r) => r.ride_id === rideId && r.status === 'accepted' && r.ride?.status === 'departed');
      if (trip) openLiveTrackForTrip(trip);
      return;
    }

    if (title.includes('new message')) {
      const driverRide = myRides.find((r) => r.id === rideId);
      if (driverRide) {
        handleNavigate('driver', 'offered');
        const senderName = (n.title || '').replace(/^New message from\s*/i, '').trim();
        const accepted = driverRide.accepted_riders || [];
        const matchedRider = accepted.find((ar) => ar.name?.toLowerCase() === senderName.toLowerCase())
          || (accepted.length === 1 ? accepted[0] : null);
        if (driverRide.status === 'posted' && matchedRider) {
          setChatTarget({
            rideId: driverRide.id,
            partnerId: matchedRider.rider_id,
            partnerName: matchedRider.name,
            rideLabel: driverRide.origin_address_text
          });
        }
        return;
      }

      handleNavigate('rider', 'trips');
      const riderTrip = myRequests.find((r) => r.ride_id === rideId && r.status === 'accepted' && r.ride?.status === 'posted');
      if (riderTrip) {
        setChatTarget({
          rideId: riderTrip.ride_id,
          partnerId: riderTrip.ride.driver_id,
          partnerName: riderTrip.driver?.name,
          rideLabel: riderTrip.ride.origin_address_text
        });
      }
      return;
    }

    if (
      ['request_accepted', 'request_declined', 'request_expired', 'no_show_flagged'].includes(type) ||
      title.includes('accepted') ||
      title.includes('declined') ||
      title.includes('cancelled') ||
      title.includes('no-show')
    ) {
      handleNavigate('rider', 'trips');
      return;
    }

    if (rideId && myRides.some((r) => r.id === rideId)) {
      handleNavigate('driver', 'offered');
    } else if (rideId && myRequests.some((r) => r.ride_id === rideId)) {
      handleNavigate('rider', 'trips');
    } else {
      handleNavigate('home');
    }
  }, [myRides, myRequests, openLiveTrackForTrip]);

  const notificationClickRef = useRef(handleNotificationClick);
  notificationClickRef.current = handleNotificationClick;

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center">
        <div className="bg-surface border border-outline rounded-lg px-6 py-4 font-body text-body-md text-on-surface-variant">
          Loading Campus Carpool...
        </div>
      </div>
    );
  }

  if (!user || activePage === 'auth' || passwordRecoveryMode) {
    return (
      <>
        <AuthVerificationPage onNavigate={handleNavigate} onToast={pushToast} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const activeDriverRide = myRides.find((r) => r.status === 'departed') || null;

  return (
    <>
      <AppShell
        activePage={activePage}
        riderTab={riderTab}
        driverTab={driverTab}
        onNavigate={handleNavigate}
        onSelectRiderTab={(t) => { setActivePage('rider'); setRiderTab(t); }}
        onSelectDriverTab={(t) => { setActivePage('driver'); setDriverTab(t); }}
        user={user}
        profile={profile}
        unreadCount={unreadCount}
        incomingCount={incomingRequests.length}
        tripsCount={myRequests.length}
        onLogout={logout}
      >
        {activePage === 'home' && (
          <HomePage
            user={user}
            profile={profile}
            myRequests={myRequests}
            incomingRequests={incomingRequests}
            myRides={myRides}
            onNavigate={handleNavigate}
            onOpenChat={(target) => setChatTarget(target)}
            onOpenLiveTrack={openLiveTrackForTrip}
            onToast={pushToast}
          />
        )}

        {activePage === 'rider' && (
          <RiderPage
            activeTab={riderTab}
            onSelectTab={setRiderTab}
            profile={profile}
            myRequests={myRequests}
            onRefreshRequests={fetchMyRequests}
            onOpenSettlement={(rideId) => setSettlementRideId(rideId)}
            onOpenChat={(target) => setChatTarget(target)}
            onOpenLiveTrack={openLiveTrackForTrip}
            onToast={pushToast}
          />
        )}

        {activePage === 'driver' && (
          <DriverPage
            activeTab={driverTab}
            onSelectTab={setDriverTab}
            profile={profile}
            vehicles={vehicles}
            incomingRequests={incomingRequests}
            myRides={myRides}
            onRefreshVehicles={fetchVehicles}
            onRefreshIncoming={fetchIncomingRequests}
            onRefreshRides={fetchMyRides}
            onRideDeparted={() => fetchMyRides()}
            onOpenSettlement={(rideId) => setSettlementRideId(rideId)}
            onOpenChat={(target) => setChatTarget(target)}
            onNavigate={handleNavigate}
            onToast={pushToast}
          />
        )}

        {activePage === 'profile' && (
          <ProfileNotificationsPage
            user={user}
            profile={profile}
            notifications={notifications}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onClickNotification={handleNotificationClick}
            onNavigate={handleNavigate}
            onLogout={logout}
            onToast={pushToast}
            focusSection={profileFocus}
          />
        )}

        {activePage === 'admin' && profile?.role === 'admin' && (
          <AdminPage
            onToast={pushToast}
            onProfileRefresh={refreshProfile}
          />
        )}
      </AppShell>

      <ActiveRideBar
        activeRide={activeDriverRide}
        onCompleted={(completedRideId) => {
          fetchMyRides();
          fetchIncomingRequests();
          if (refreshProfile) refreshProfile();
          if (completedRideId) setSettlementRideId(completedRideId);
        }}
        onToast={pushToast}
      />

      <ChatDrawer
        isOpen={Boolean(chatTarget)}
        onClose={() => setChatTarget(null)}
        rideId={chatTarget?.rideId}
        partnerId={chatTarget?.partnerId}
        partnerName={chatTarget?.partnerName}
        rideLabel={chatTarget?.rideLabel}
      />

      <LiveGpsDrawer
        isOpen={Boolean(trackTarget)}
        onClose={() => setTrackTarget(null)}
        rideId={trackTarget?.rideId}
        driverName={trackTarget?.driverName}
        rideLabel={trackTarget?.rideLabel}
        arrivedAt={trackTarget?.arrivedAt}
      />

      <RideSettlementModal
        isOpen={Boolean(settlementRideId)}
        onClose={() => setSettlementRideId(null)}
        rideId={settlementRideId}
        onToast={pushToast}
        onUpdated={() => {
          if (refreshProfile) refreshProfile();
          fetchMyRequests();
          fetchMyRides();
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CarpoolWorkspace />
    </AuthProvider>
  );
}
