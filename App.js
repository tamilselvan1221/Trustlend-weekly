import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  Modal,
  Image,
  Dimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import Constants from 'expo-constants';
import {
  Calendar,
  DollarSign,
  Users,
  Plus,
  ArrowLeft,
  LogOut,
  ChevronRight,
  Search,
  CheckCircle,
  AlertCircle,
  Clock,
  UserCheck,
  Coins,
  ClipboardList,
  Edit3,
  Trash2,
  Lock,
  User as UserIcon,
  Layers,
  FileText,
  Share2,
  Check,
  X,
  TrendingUp,
  Award
} from 'lucide-react-native';

const getApiUrl = () => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const hostUri = Constants.expoConfig?.hostUri;
    const localIp = hostUri ? hostUri.split(':')[0] : 'localhost';
    return `http://${localIp}:5001/api`;
  }
  return 'https://trustlend-weekly.onrender.com/api';
};

const getWsUrl = () => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const hostUri = Constants.expoConfig?.hostUri;
    const localIp = hostUri ? hostUri.split(':')[0] : 'localhost';
    return `ws://${localIp}:5001`;
  }
  return 'wss://trustlend-weekly.onrender.com';
};

const API_URL = getApiUrl();
const WS_URL = getWsUrl();

// Day Configuration with Distinct Colors
const DAYS_CONFIG = [
  { key: 'thursday', label: 'Theur', shortLabel: 'Thu', color: '#10b981', lightColor: 'rgba(16, 185, 129, 0.15)' },
  { key: 'friday', label: 'Pargoan', shortLabel: 'Fri', color: '#f59e0b', lightColor: 'rgba(245, 158, 11, 0.15)' },
  { key: 'saturday', label: 'Yawat', shortLabel: 'Sat', color: '#06b6d4', lightColor: 'rgba(6, 182, 212, 0.15)' },
  { key: 'sunday', label: 'Shirur', shortLabel: 'Sun', color: '#f43f5e', lightColor: 'rgba(244, 63, 94, 0.15)' },
  { key: 'monday', label: 'Daund', shortLabel: 'Mon', color: '#a855f7', lightColor: 'rgba(168, 85, 247, 0.15)' },
  { key: 'tuesday', label: 'Baramati', shortLabel: 'Tue', color: '#f97316', lightColor: 'rgba(249, 115, 22, 0.15)' }
];

const getDayColor = (dayKey) => {
  const cfg = DAYS_CONFIG.find(d => d.key === dayKey?.toLowerCase());
  return cfg ? cfg.color : '#10b981';
};

const getISTDateString = (d = new Date()) => {
  const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
  const istDate = new Date(utc + (3600000 * 5.5));
  const yyyy = istDate.getFullYear();
  const mm = String(istDate.getMonth() + 1).padStart(2, '0');
  const dd = String(istDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export default function App() {
  // Session & Auth States
  const [session, setSession] = useState(null);
  const [token, setToken] = useState(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginRole, setLoginRole] = useState('owner'); // 'owner' or 'collector'

  // Navigation States
  const [activeTab, setActiveTab] = useState('home'); // 'home', 'day_detail', 'overall', 'reports', 'profile'
  const [currentScreen, setCurrentScreen] = useState('dashboard'); // 'dashboard', 'add_customer', 'customer_details', 'add_collection'
  const [selectedDay, setSelectedDay] = useState('thursday'); // active day selected
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);

  // Data States
  const [dayCustomers, setDayCustomers] = useState({}); // { thursday: [], friday: [], ... }
  const [overallCustomers, setOverallCustomers] = useState([]);
  const [collections, setCollections] = useState([]);
  const [users, setUsers] = useState([]);

  // Filter & Search States
  const [customerSearch, setCustomerSearch] = useState('');
  const [colSearchQuery, setColSearchQuery] = useState('');
  const [colSelectedCustomer, setColSelectedCustomer] = useState(null);
  const [colPaidAmount, setColPaidAmount] = useState('');
  const [colDate, setColDate] = useState(getISTDateString());
  const [colSuggestions, setColSuggestions] = useState([]);
  const [showColSuggestions, setShowColSuggestions] = useState(false);

  // Edit Collection Form State (Owner)
  const [selectedCollectionId, setSelectedCollectionId] = useState(null);
  const [editColAmount, setEditColAmount] = useState('');
  const [editColDate, setEditColDate] = useState('');

  // Password Modification States (Profile)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Collector Management States
  const [collectorSearch, setCollectorSearch] = useState('');
  const [selectedCollectorId, setSelectedCollectorId] = useState(null);
  const [collForm, setCollForm] = useState({
    name: '',
    phone: '',
    username: '',
    password: '',
    confirmPassword: '',
    status: 'Active'
  });

  // Day Customer View Filter Tabs State
  const [dayCustViewFilter, setDayCustViewFilter] = useState('active'); // active, unpaid_today, baddebt, closed
  const [dayCustSearch, setDayCustSearch] = useState('');

  // Owner Management Form State
  const [ownerForm, setOwnerForm] = useState({
    name: '',
    phone: '',
    username: '',
    password: '',
    confirmPassword: ''
  });

  // Report States
  const [reportType, setReportType] = useState('collections'); // 'collections' or 'amount_given'
  const [reportPeriod, setReportPeriod] = useState('today'); // 'today', 'yesterday', 'weekly', 'custom'
  const [reportStartDate, setReportStartDate] = useState(getISTDateString());
  const [reportEndDate, setReportEndDate] = useState(getISTDateString());

  // Customer Form
  const [custForm, setCustForm] = useState({
    name: '',
    loanAmount: '',
    magimai: '',
    loanDate: getISTDateString()
  });

  // UI / UX Feedback States
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [isOnline, setIsOnline] = useState(true);

  // History Modal State & Input Focus Ref
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState(null);
  const colAmountInputRef = useRef(null);
  const wsRef = useRef(null);

  const openCustomerHistory = (cust) => {
    setHistoryCustomer(cust);
    setHistoryModalVisible(true);
  };

  const isSameCustomer = (c, customer, fallbackDay) => {
    if (!c || !customer) return false;
    const colDay = (c.dayName || '').trim().toLowerCase();
    const targetDay = (customer.dayName || fallbackDay || '').trim().toLowerCase();
    if (colDay !== targetDay) return false;

    const sameId = Number(c.customerId) === Number(customer.id);
    const sameName = Boolean(
      c.customerName &&
      customer.name &&
      c.customerName.trim().toLowerCase() === customer.name.trim().toLowerCase()
    );

    return sameId && (sameName || !c.customerName);
  };

  // Format currency in Indian Rupees
  const formatCurrency = (amt) => {
    const num = Number(amt) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
  };

  const triggerToast = (msg, type = 'info') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // API helper with JWT Authorization Header
  const apiFetch = async (url, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };
    return fetch(url, { ...options, headers });
  };

  // Load session from AsyncStorage on mount
  useEffect(() => {
    const loadSession = async () => {
      try {
        const storedToken = await AsyncStorage.getItem('weekly_token');
        const storedUser = await AsyncStorage.getItem('weekly_user');
        if (storedToken && storedUser) {
          setToken(storedToken);
          setSession(JSON.parse(storedUser));
        }
      } catch (e) {
        console.error('Failed to load session:', e);
      }
    };
    loadSession();
  }, []);

  // Fetch Core Data on session login
  useEffect(() => {
    if (session && token) {
      fetchBackendData();
      connectWebSocket();
    } else {
      if (wsRef.current) wsRef.current.close();
    }
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [session, token]);

  const fetchBackendData = async () => {
    setIsLoading(true);
    try {
      // Fetch day-specific customers for all 6 days
      const customerMap = {};
      for (const day of DAYS_CONFIG) {
        const res = await apiFetch(`${API_URL}/customers/${day.key}`);
        if (res.ok) {
          const data = await res.json();
          customerMap[day.key] = Array.isArray(data) ? data : [];
        }
      }
      setDayCustomers(customerMap);

      // Fetch overall customers for Owner
      if (session.role === 'owner') {
        const overallRes = await apiFetch(`${API_URL}/customers/all/overall`);
        if (overallRes.ok) {
          const overallData = await overallRes.json();
          setOverallCustomers(Array.isArray(overallData) ? overallData : []);
        }

        const usersRes = await apiFetch(`${API_URL}/collectors`);
        if (usersRes.ok) {
          const usersData = await usersRes.json();
          setUsers(Array.isArray(usersData) ? usersData : []);
        }
      }

      // Fetch collections
      const colRes = await apiFetch(`${API_URL}/collections`);
      if (colRes.ok) {
        const colData = await colRes.json();
        setCollections(Array.isArray(colData) ? colData : []);
      }
    } catch (err) {
      console.error('Error fetching backend data:', err);
      triggerToast('Could not sync with SQL database backend.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // WebSockets Real-time Handler
  const connectWebSocket = () => {
    if (wsRef.current) wsRef.current.close();
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (
          payload.type === 'NEW_COLLECTION' || 
          payload.type === 'CUSTOMER_UPDATED' || 
          payload.type === 'CUSTOMER_DELETED' || 
          payload.type === 'COLLECTION_UPDATED' || 
          payload.type === 'COLLECTION_DELETED' ||
          payload.type === 'COLLECTOR_UPDATED' ||
          payload.type === 'COLLECTOR_DELETED'
        ) {
          fetchBackendData();
        }
      } catch (e) {
        console.error('WebSocket Error:', e);
      }
    };
  };

  // Login Submit
  const handleLogin = async () => {
    if (!usernameInput.trim() || !passwordInput.trim()) {
      triggerToast('Username and Password are required.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput.trim(),
          role: loginRole
        })
      });
      const data = await res.json();

      if (res.ok) {
        setToken(data.token);
        setSession(data.user);
        await AsyncStorage.setItem('weekly_token', data.token);
        await AsyncStorage.setItem('weekly_user', JSON.stringify(data.user));
        triggerToast(`Welcome back, ${data.user.name}!`, 'success');
      } else {
        triggerToast(data.error || 'Invalid credentials.', 'error');
      }
    } catch (e) {
      triggerToast('Failed to connect to authentication server.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Logout
  const handleLogout = async () => {
    setSession(null);
    setToken(null);
    await AsyncStorage.multiRemove(['weekly_token', 'weekly_user']);
  };

  // Save Customer (Add / Reactivate for Day)
  const handleSaveCustomer = async (forceReactivate = false) => {
    const { name, loanAmount, loanDate, magimai } = custForm;
    if (!name.trim() || !loanAmount) {
      triggerToast('Customer Name and Amount Given are required.', 'error');
      return;
    }

    const amt = Number(loanAmount);
    if (isNaN(amt) || amt <= 0) {
      triggerToast('Amount Given must be a positive number.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        name: name.trim(),
        loanAmount: amt,
        loanDate,
        magimai: magimai ? Number(magimai) : 0,
        forceReactivate
      };

      const res = await apiFetch(`${API_URL}/customers/${selectedDay}`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.status === 409 || data.code === 'CLOSED_EXISTS') {
        setIsLoading(false);
        Alert.alert(
          'Customer Already Exists',
          'This customer has previously completed their loan for this day.\nDo you want to activate this customer with a new loan amount?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Activate Customer',
              onPress: () => handleSaveCustomer(true)
            }
          ]
        );
        return;
      }

      if (res.ok) {
        triggerToast(`Saved record for ${name} under ${selectedDay.toUpperCase()}`, 'success');
        setCustForm({
          name: '',
          loanAmount: '',
          magimai: '',
          loanDate: getISTDateString()
        });
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to save record.', 'error');
      }
    } catch (e) {
      triggerToast('API server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Save Collection Entry
  const handleSaveCollection = async () => {
    if (!colSelectedCustomer || !colPaidAmount) {
      triggerToast('Please select a customer and enter paid amount.', 'error');
      return;
    }

    const amt = Number(colPaidAmount);
    if (isNaN(amt) || amt <= 0) {
      triggerToast('Paid Amount must be positive.', 'error');
      return;
    }

    if (amt > colSelectedCustomer.remainingAmount) {
      triggerToast(`Paid amount cannot exceed Remaining Balance (${formatCurrency(colSelectedCustomer.remainingAmount)})`, 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/collections`, {
        method: 'POST',
        body: JSON.stringify({
          customerId: colSelectedCustomer.id,
          collectedAmount: amt,
          collectedBy: session.name,
          collectionDate: colDate,
          dayName: selectedDay
        })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast(`Payment of ${formatCurrency(amt)} saved!`, 'success');
        setColSelectedCustomer(null);
        setColSearchQuery('');
        setColPaidAmount('');
        setColDate(getISTDateString());
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to save payment.', 'error');
      }
    } catch (e) {
      triggerToast('Network request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Delete Customer (Owner Only)
  const handleDeleteCustomer = (dayKey, custId) => {
    Alert.alert(
      'Delete Customer Record',
      'Are you sure you want to permanently delete this customer record?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              const res = await apiFetch(`${API_URL}/customers/${dayKey}/${custId}`, {
                method: 'DELETE'
              });
              if (res.ok) {
                triggerToast('Customer record deleted.', 'success');
                setCurrentScreen('dashboard');
                fetchBackendData();
              } else {
                const data = await res.json();
                triggerToast(data.error || 'Failed to delete record.', 'error');
              }
            } catch (e) {
              triggerToast('API connection error.', 'error');
            } finally {
              setIsLoading(false);
            }
          }
        }
      ]
    );
  };

  // Delete Collection (Owner Only)
  const handleDeleteCollection = (id) => {
    Alert.alert(
      'Delete Payment Log',
      'Are you sure you want to delete this collection entry? This will reverse the customer remaining balance.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              const res = await apiFetch(`${API_URL}/collections/${id}`, {
                method: 'DELETE'
              });
              if (res.ok) {
                triggerToast('Collection entry deleted and reversed.', 'success');
                fetchBackendData();
              } else {
                const data = await res.json();
                triggerToast(data.error || 'Failed to delete entry.', 'error');
              }
            } catch (e) {
              triggerToast('API connection error.', 'error');
            } finally {
              setIsLoading(false);
            }
          }
        }
      ]
    );
  };

  // Collectors Management Handlers
  const handleSaveCollector = async () => {
    const { name, phone, username, password, confirmPassword } = collForm;
    if (!name.trim() || !phone.trim() || !username.trim() || !password.trim()) {
      triggerToast('All fields are mandatory.', 'error');
      return;
    }
    if (password !== confirmPassword) {
      triggerToast('Passwords do not match.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/collectors`, {
        method: 'POST',
        body: JSON.stringify({ name, phone, username, password })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast(`Added Collector profile for ${name}`, 'success');
        setCollForm({
          name: '',
          phone: '',
          username: '',
          password: '',
          confirmPassword: '',
          status: 'Active'
        });
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to create collector.', 'error');
      }
    } catch (e) {
      triggerToast('Server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveCollectorEdit = async () => {
    const { name, phone, username, password, confirmPassword, status } = collForm;
    if (!name.trim() || !phone.trim() || !username.trim()) {
      triggerToast('Name, Phone and Username are mandatory.', 'error');
      return;
    }
    if (password && password !== confirmPassword) {
      triggerToast('Passwords do not match.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/collectors/${selectedCollectorId}`, {
        method: 'PUT',
        body: JSON.stringify({ name, phone, username, password, status })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast('Collector profile updated.', 'success');
        setCollForm({
          name: '',
          phone: '',
          username: '',
          password: '',
          confirmPassword: '',
          status: 'Active'
        });
        setSelectedCollectorId(null);
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to update collector.', 'error');
      }
    } catch (e) {
      triggerToast('Server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteCollector = (id) => {
    Alert.alert(
      'Delete Collector',
      'Are you sure you want to delete this cash collector?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              const res = await apiFetch(`${API_URL}/collectors/${id}`, { method: 'DELETE' });
              const data = await res.json();
              if (res.ok) {
                triggerToast('Collector deleted successfully.', 'success');
                fetchBackendData();
              } else {
                triggerToast(data.error || 'Failed to delete collector.', 'error');
              }
            } catch (e) {
              triggerToast('Server request failed.', 'error');
            } finally {
              setIsLoading(false);
            }
          }
        }
      ]
    );
  };

  const openEditCollector = (coll) => {
    setSelectedCollectorId(coll.id);
    setCollForm({
      name: coll.name,
      phone: coll.phone,
      username: coll.username,
      password: '',
      confirmPassword: '',
      status: coll.status || 'Active'
    });
    setCurrentScreen('edit_collector');
  };

  const handleMakeEntryForCustomer = (cust) => {
    if (!cust) return;
    setHistoryModalVisible(false);
    const dayKey = (cust.dayName || selectedDay || 'thursday').toLowerCase();
    setSelectedDay(dayKey);
    setColSelectedCustomer(cust);
    setColSearchQuery(cust.name);
    setColPaidAmount('');
    setColSuggestions([]);
    setShowColSuggestions(false);
    setColDate(getISTDateString());
    setActiveTab('day_detail');
    setCurrentScreen('add_collection');
    setTimeout(() => {
      colAmountInputRef.current?.focus();
    }, 150);
  };

  const openEditCustomer = (dayName, cust) => {
    setSelectedDay(dayName);
    setSelectedCustomerId(cust.id);
    setCustForm({
      name: cust.name,
      loanAmount: String(cust.loanAmount),
      magimai: cust.magimai ? String(cust.magimai) : '',
      loanDate: cust.loanDate || cust.loandate || ''
    });
    setCurrentScreen('edit_customer');
  };

  const handleSaveCustomerEdit = async () => {
    const { name, loanAmount, loanDate, magimai } = custForm;
    if (!name.trim()) {
      triggerToast('Name is required.', 'error');
      return;
    }

    const amt = loanAmount ? Number(loanAmount) : undefined;
    if (amt !== undefined && (isNaN(amt) || amt <= 0)) {
      triggerToast('Loan Amount must be a positive number.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/customers/${selectedDay}/${selectedCustomerId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          loanAmount: amt,
          loanDate,
          magimai: magimai !== '' && magimai !== undefined ? Number(magimai) : 0
        })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast('Record updated successfully.', 'success');
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to update details.', 'error');
      }
    } catch (e) {
      triggerToast('Network request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveCollectionEdit = async () => {
    if (!editColAmount.trim() || !editColDate.trim()) {
      triggerToast('Amount and Date are required.', 'error');
      return;
    }
    const amt = Number(editColAmount);
    if (isNaN(amt) || amt <= 0) {
      triggerToast('Amount must be a positive number.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/collections/${selectedCollectionId}`, {
        method: 'PUT',
        body: JSON.stringify({
          collectedAmount: amt,
          collectionDate: editColDate
        })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast('Collection updated successfully.', 'success');
        setSelectedCollectionId(null);
        setEditColAmount('');
        setEditColDate('');
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to update collection.', 'error');
      }
    } catch (e) {
      triggerToast('Server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      triggerToast('All password fields are mandatory.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      triggerToast('Passwords do not match.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/users/${session.id}/password`, {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast('Password changed successfully!', 'success');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        triggerToast(data.error || 'Failed to update password.', 'error');
      }
    } catch (e) {
      triggerToast('Server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveOwner = async () => {
    const { name, phone, username, password, confirmPassword } = ownerForm;
    if (!name.trim() || !phone.trim() || !username.trim() || !password.trim()) {
      triggerToast('All fields are mandatory.', 'error');
      return;
    }
    if (password !== confirmPassword) {
      triggerToast('Passwords do not match.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/owners`, {
        method: 'POST',
        body: JSON.stringify({ name, phone, username, password })
      });
      const data = await res.json();
      if (res.ok) {
        triggerToast(`Added Owner profile for ${name}`, 'success');
        setOwnerForm({
          name: '',
          phone: '',
          username: '',
          password: '',
          confirmPassword: ''
        });
        setCurrentScreen('dashboard');
        fetchBackendData();
      } else {
        triggerToast(data.error || 'Failed to create owner.', 'error');
      }
    } catch (e) {
      triggerToast('Server request failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Helper customer search for collection entry
  const handleCollectionSearchChange = (text) => {
    setColSearchQuery(text);
    if (!text.trim()) {
      setColSuggestions([]);
      setShowColSuggestions(false);
      return;
    }
    const currentList = dayCustomers[selectedDay] || [];
    const filtered = currentList.filter(
      c => c.status === 'Active' && c.name.toLowerCase().includes(text.toLowerCase())
    );
    setColSuggestions(filtered);
    setShowColSuggestions(true);
  };

  // Helper date logic
  const todayStr = getISTDateString();
  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  const yesterdayStr = getISTDateString(yDate);

  // Weekly Cycle Helper (Starts Thursday, ends Tuesday, refreshes Thursday)
  const getMostRecentThursday = () => {
    const d = new Date();
    const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
    const istDate = new Date(utc + (3600000 * 5.5));
    const day = istDate.getDay(); // 0 is Sunday, 1 is Monday, ..., 4 is Thursday
    const daysToSubtract = (day >= 4) ? (day - 4) : (day + 3);
    const resultDate = new Date(istDate);
    resultDate.setDate(istDate.getDate() - daysToSubtract);
    return getISTDateString(resultDate);
  };

  const cycleStartDate = getMostRecentThursday();

  // Active Day Naming Helpers
  const activeDayCfg = selectedDay ? (DAYS_CONFIG.find(d => d.key === selectedDay.toLowerCase()) || {}) : {};
  const activeDayName = activeDayCfg.label || (selectedDay ? (selectedDay.charAt(0).toUpperCase() + selectedDay.slice(1)) : '');
  const activeDayShort = activeDayCfg.shortLabel || (selectedDay ? selectedDay.slice(0, 3).toUpperCase() : '');

  // Get cycle date for a specific day key
  const getCycleDateForDay = (dayKey) => {
    if (!dayKey) return '';
    const dayOrder = ['thursday', 'friday', 'saturday', 'sunday', 'monday', 'tuesday'];
    const index = dayOrder.indexOf(dayKey.toLowerCase());
    if (index === -1) return '';
    if (!cycleStartDate) return '';
    const parts = cycleStartDate.split('-');
    if (parts.length < 3) return '';
    const d = new Date(
      parseInt(parts[0], 10),
      parseInt(parts[1], 10) - 1,
      parseInt(parts[2], 10),
      12, 0, 0
    );
    d.setDate(d.getDate() + index);
    return getISTDateString(d);
  };

  const targetDayDate = getCycleDateForDay(selectedDay);

  // Calculate day-specific customer stats
  const activeDayCustomers = ((dayCustomers || {})[selectedDay] || []).filter(c => c && c.status === 'Active');
  const closedDayCustomers = ((dayCustomers || {})[selectedDay] || []).filter(c => c && c.status === 'Closed');
  const dayBadDebtCustomers = ((dayCustomers || {})[selectedDay] || []).filter(c => c && c.status === 'BadDebt');

  const dayTotalRemaining = ((dayCustomers || {})[selectedDay] || []).reduce((sum, c) => sum + Number((c && c.remainingAmount) || 0), 0);
  const dayTodaysCollections = collections.filter(c => c && (c.dayName || '').toLowerCase() === (selectedDay || '').toLowerCase() && c.collectionDate === targetDayDate);
  const dayTodaysCollectedTotal = dayTodaysCollections.reduce((sum, c) => sum + Number((c && c.collectedAmount) || 0), 0);

  const dayTodaysIssuedLoans = ((dayCustomers || {})[selectedDay] || []).filter(c => c && (c.loanDate || c.loandate) === targetDayDate);
  const dayTodaysIssuedLoanTotal = dayTodaysIssuedLoans.reduce((sum, c) => sum + Number((c && c.loanAmount) || 0), 0);

  const dayPaidCustomerIds = new Set(dayTodaysCollections.map(c => Number(c.customerId)));
  const dayUnpaidTodayCustomers = activeDayCustomers.filter(c => {
    if (dayPaidCustomerIds.has(Number(c.id))) return false;
    const lDate = c.loanDate || c.loandate || '';
    if (lDate >= targetDayDate) return false;
    return true;
  });

  const dayNewCustomers = activeDayCustomers.filter(c => {
    const lDate = c.loanDate || c.loandate || '';
    return lDate >= cycleStartDate;
  });
  const dayPaidCustomers = activeDayCustomers.filter(c => dayPaidCustomerIds.has(Number(c.id)));

  // Overall Owner calculations across all 6 days (calculated from overallCustomers state for robustness)
  const overallTotalOutstandingPending = overallCustomers.reduce((sum, c) => sum + Number(c.remainingAmount || 0), 0);
  const overallTodaysCollectedTotal = collections.filter(c => c.collectionDate === todayStr).reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);

  const overallTodaysIssuedLoanTotal = overallCustomers
    .filter(c => (c.loanDate || c.loandate) === todayStr)
    .reduce((sum, c) => sum + Number(c.loanAmount || 0), 0);

  const weeklyCycleIssuedLoanTotal = overallCustomers
    .filter(c => {
      const lDate = c.loanDate || c.loandate || '';
      return lDate >= cycleStartDate && lDate <= todayStr;
    })
    .reduce((sum, c) => sum + Number(c.loanAmount || 0), 0);

  const weeklyCycleCollectedTotal = collections
    .filter(c => {
      const colDateVal = c.collectionDate || '';
      return colDateVal >= cycleStartDate && colDateVal <= todayStr;
    })
    .reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);

  const weeklyCycleMagimaiTotal = overallCustomers
    .filter(c => {
      const lDate = c.loanDate || c.loandate || '';
      return lDate >= cycleStartDate && lDate <= todayStr;
    })
    .reduce((sum, c) => sum + Number(c.magimai || 0), 0);

  const overallMagimaiTotal = overallCustomers.reduce((sum, c) => sum + Number(c.magimai || 0), 0);

  // Last Week Thursday-Tuesday boundary logic
  const cycleDateParts = cycleStartDate.split('-');
  const cycleDateObj = new Date(
    parseInt(cycleDateParts[0], 10),
    parseInt(cycleDateParts[1], 10) - 1,
    parseInt(cycleDateParts[2], 10),
    12, 0, 0
  );
  const lastWeekThursday = getISTDateString(new Date(cycleDateObj.getTime() - 7 * 86400000));
  const lastWeekTuesday = getISTDateString(new Date(cycleDateObj.getTime() - 2 * 86400000));

  const filteredCollections = collections.filter(c => {
    const colDateVal = c.collectionDate || '';
    if (reportPeriod === 'today') {
      return colDateVal === todayStr;
    }
    if (reportPeriod === 'this_week') {
      return colDateVal >= cycleStartDate && colDateVal <= todayStr;
    }
    if (reportPeriod === 'last_week') {
      return colDateVal >= lastWeekThursday && colDateVal <= lastWeekTuesday;
    }
    if (reportPeriod === 'custom') {
      return colDateVal >= reportStartDate && colDateVal <= reportEndDate;
    }
    return true; // 'all'
  });

  const filteredCollectionsTotal = filteredCollections.reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);

  // PDF Export for Collections Report
  const exportReportToPDF = async () => {
    try {
      if (!filteredCollections || filteredCollections.length === 0) {
        triggerToast('No collection records to export.', 'info');
        return;
      }

      const periodTitle = 
        reportPeriod === 'today' ? "Today's Collections" :
        reportPeriod === 'this_week' ? "This Week's Collections (Thu-Tue)" :
        reportPeriod === 'last_week' ? "Last Week's Collections (Thu-Tue)" :
        reportPeriod === 'custom' ? `Custom Period (${reportStartDate} to ${reportEndDate})` :
        "All Collections";

      const htmlContent = `
        <html>
          <head>
            <style>
              body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 30px; color: #0f172a; }
              .header { text-align: center; border-bottom: 2px solid #a855f7; padding-bottom: 20px; margin-bottom: 25px; }
              h1 { color: #6b21a8; margin: 0; font-size: 26px; }
              .sub-title { font-size: 13px; color: #64748b; margin-top: 4px; }
              .meta-row { display: flex; justify-content: space-between; font-size: 12px; color: #64748b; margin-top: 15px; background-color: #f8fafc; padding: 10px; border-radius: 6px; }
              .stats-container { display: flex; justify-content: space-between; margin-bottom: 25px; margin-top: 20px; }
              .stat-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; width: 45%; background-color: #faf5ff; }
              .stat-title { font-size: 11px; text-transform: uppercase; color: #7e22ce; margin: 0 0 5px 0; font-weight: bold; }
              .stat-val { font-size: 22px; font-weight: bold; color: #3b0764; margin: 0; }
              table { width: 100%; border-collapse: collapse; margin-top: 15px; }
              th, td { border: 1px solid #e2e8f0; padding: 10px 12px; text-align: left; font-size: 12px; }
              th { background-color: #f3e8ff; color: #581c87; font-weight: bold; text-transform: uppercase; font-size: 10px; }
              tr:nth-child(even) { background-color: #f8fafc; }
              .day-badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; color: #fff; background-color: #a855f7; text-transform: uppercase; }
              .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 15px; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>TrustLend Weekly Collections Ledger</h1>
              <div class="sub-title">Weekly Collection Statement Report</div>
              <div class="meta-row">
                <span><b>Report Filter:</b> ${periodTitle}</span>
                <span><b>Generated:</b> ${new Date().toLocaleString()}</span>
              </div>
            </div>
            <div class="stats-container">
              <div class="stat-box">
                <p class="stat-title">Total Collected Amount</p>
                <p class="stat-val">${formatCurrency(filteredCollectionsTotal)}</p>
              </div>
              <div class="stat-box">
                <p class="stat-title">Total Records Count</p>
                <p class="stat-val">${filteredCollections.length} Entries</p>
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Customer Name</th>
                  <th>Location / Day</th>
                  <th>Amount Collected</th>
                  <th>Collected By</th>
                  <th>Date Recorded</th>
                </tr>
              </thead>
              <tbody>
                ${filteredCollections.map(col => {
                  const dayCfg = DAYS_CONFIG.find(d => d.key === col.dayName?.toLowerCase()) || {};
                  const locName = dayCfg.label || col.dayName || '';
                  return `
                    <tr>
                      <td><b>${col.customerName}</b></td>
                      <td><span class="day-badge">${locName}</span></td>
                      <td><b style="color: #15803d;">₹${Number(col.collectedAmount || 0).toLocaleString('en-IN')}</b></td>
                      <td>${col.collectedBy || 'Collector'}</td>
                      <td>${col.collectionDate} ${col.createdTime || ''}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
            <div class="footer">
              TrustLend Weekly Money Lending System • Standalone Ledger Statement Report
            </div>
          </body>
        </html>
      `;
      const { uri } = await Print.printToFileAsync({ html: htmlContent });
      await Sharing.shareAsync(uri);
    } catch (e) {
      triggerToast('Error generating PDF collection report.', 'error');
    }
  };

  // Excel CSV Export for Collections Report
  const exportReportToExcel = async () => {
    try {
      if (!filteredCollections || filteredCollections.length === 0) {
        triggerToast('No collection records to export.', 'info');
        return;
      }

      let csvContent = 'Customer Name,Location/Day,Collected Amount (INR),Collected By,Collection Date,Created Time\n';
      filteredCollections.forEach(col => {
        const dayCfg = DAYS_CONFIG.find(d => d.key === col.dayName?.toLowerCase()) || {};
        const locName = dayCfg.label || col.dayName || '';
        csvContent += `"${col.customerName}","${locName}",${col.collectedAmount},"${col.collectedBy}","${col.collectionDate}","${col.createdTime || ''}"\n`;
      });
      const fileUri = `${FileSystem.documentDirectory}TrustLend_Weekly_Report_${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csvContent, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(fileUri);
    } catch (e) {
      triggerToast('Error generating Excel CSV report.', 'error');
    }
  };

  const filteredCollectors = users.filter(u =>
    (u.name || '').toLowerCase().includes(collectorSearch.toLowerCase()) ||
    (u.phone || '').includes(collectorSearch)
  );

  // Currently selected customer details
  const selectedCustomer = ((dayCustomers || {})[selectedDay] || []).find(c => c && c.id === selectedCustomerId);

  return (
    <SafeAreaView style={styles.container}>
      {/* Toast Notification Popup */}
      {toastMessage && (
        <View style={[styles.toast, toastMessage.type === 'error' ? styles.toastError : styles.toastSuccess]}>
          <Text style={styles.toastText}>{toastMessage.text}</Text>
        </View>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#10b981" />
        </View>
      )}

      {/* --- LOGIN SCREEN --- */}
      {!session ? (
        <View style={styles.loginContainer}>
          <View style={styles.loginCard}>
            <View style={styles.logoContainer}>
              <Image source={require('./assets/weekly_logo.png')} style={styles.appLogo} />
              <Text style={styles.appNameText}>TrustLend Weekly</Text>
              <Text style={styles.appSubtitleText}>Weekly Money Lending & Collection System</Text>
            </View>

            {/* Role Toggle Buttons */}
            <View style={styles.roleToggleContainer}>
              <TouchableOpacity
                style={[styles.roleBtn, loginRole === 'owner' && styles.roleBtnActive]}
                onPress={() => setLoginRole('owner')}
              >
                <Text style={[styles.roleBtnText, loginRole === 'owner' && styles.roleBtnTextActive]}>Owner Login</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleBtn, loginRole === 'collector' && styles.roleBtnActive]}
                onPress={() => setLoginRole('collector')}
              >
                <Text style={[styles.roleBtnText, loginRole === 'collector' && styles.roleBtnTextActive]}>Collector Login</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Username</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter username"
                placeholderTextColor="#64748b"
                value={usernameInput}
                onChangeText={setUsernameInput}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter password"
                placeholderTextColor="#64748b"
                secureTextEntry
                value={passwordInput}
                onChangeText={setPasswordInput}
              />
            </View>

            <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin}>
              <Text style={styles.primaryBtnText}>Login Account</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* --- MAIN APP SCREEN --- */
        <View style={styles.appWrapper}>
          {/* TOP APP BAR HEADER */}
          <View style={styles.headerBar}>
            <View style={styles.headerBrandRow}>
              <Image source={require('./assets/weekly_logo.png')} style={styles.headerLogo} />
              <View>
                <Text style={styles.headerTitle}>TrustLend Weekly</Text>
                <Text style={styles.headerSub}>Logged in as: <Text style={{ color: '#a855f7', fontWeight: 'bold' }}>{session.name} ({session.role.toUpperCase()})</Text></Text>
              </View>
            </View>

            <TouchableOpacity style={styles.headerLogoutBtn} onPress={handleLogout}>
              <LogOut size={16} color="#f8fafc" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.mainScroll} contentContainerStyle={{ paddingBottom: 80 }} keyboardShouldPersistTaps="handled">

            {/* ============================================================== */}
            {/* --- TAB: HOME DASHBOARD (6 DAYS + OVERALL) --- */}
            {/* ============================================================== */}
            {activeTab === 'home' && (
              <View style={styles.screenPadding}>
                <Text style={styles.screenHeading}>Weekly Collection Schedule</Text>

                {/* DAYS CARDS GRID */}
                <View style={styles.daysGrid}>
                  {DAYS_CONFIG.map((day) => {
                    const count = ((dayCustomers || {})[day.key] || []).filter(c => c.status === 'Active').length;
                    const dayCycleDate = getCycleDateForDay(day.key);
                    const dayCycleLoans = ((dayCustomers || {})[day.key] || []).filter(c => (c.loanDate || c.loandate) === dayCycleDate);
                    const dayCycleLoanTotal = dayCycleLoans.reduce((sum, c) => sum + Number(c.loanAmount || 0), 0);
                    const dayCycleMagimaiTotal = dayCycleLoans.reduce((sum, c) => sum + Number(c.magimai || 0), 0);
                    const dayCycleCollections = (collections || []).filter(c => c && (c.dayName || '').toLowerCase() === day.key.toLowerCase() && c.collectionDate === dayCycleDate);
                    const dayCycleCollectedTotal = dayCycleCollections.reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);

                    return (
                      <TouchableOpacity
                        key={day.key}
                        style={[styles.dayCard, { borderColor: day.color }]}
                        onPress={() => {
                          setSelectedDay(day.key);
                          setActiveTab('day_detail');
                          setCurrentScreen('dashboard');
                        }}
                      >
                        <View style={styles.dayCardHeader}>
                          <View style={[styles.dayBadge, { backgroundColor: day.color }]}>
                            <Text style={styles.dayBadgeText}>{day.shortLabel}</Text>
                          </View>
                          <ChevronRight size={18} color="#94a3b8" />
                        </View>

                        <Text style={styles.dayCardTitle}>{day.label}</Text>
                        <Text style={styles.dayCardSub}>{count} Active Customer(s)</Text>
                        <Text style={[styles.dayCardSub, { marginTop: 2, color: day.color, fontWeight: '500' }]}>
                          Given: {formatCurrency(dayCycleLoanTotal)}
                        </Text>
                        <Text style={[styles.dayCardSub, { marginTop: 2, color: '#10b981', fontWeight: '500' }]}>
                          Collected: {formatCurrency(dayCycleCollectedTotal)}
                        </Text>
                        <Text style={[styles.dayCardSub, { marginTop: 2, color: '#ec4899', fontWeight: '500' }]}>
                          Magimai: {formatCurrency(dayCycleMagimaiTotal)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* OVERALL CARD (OWNER ONLY) */}
                {session.role === 'owner' && (
                  <TouchableOpacity
                    style={styles.overallCard}
                    onPress={() => {
                      setActiveTab('overall');
                      setCurrentScreen('dashboard');
                    }}
                  >
                    <View style={styles.overallCardRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.overallCardTitle}>Overall Master Ledger</Text>
                        <Text style={styles.overallCardSub}>View combined metrics & customer records across all 6 days</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
                          <Text style={[styles.dayCardSub, { color: '#c084fc', fontWeight: '600' }]}>
                            Given: {formatCurrency(weeklyCycleIssuedLoanTotal)}
                          </Text>
                          <Text style={[styles.dayCardSub, { color: '#34d399', fontWeight: '600' }]}>
                            Collected: {formatCurrency(weeklyCycleCollectedTotal)}
                          </Text>
                          <Text style={[styles.dayCardSub, { color: '#ec4899', fontWeight: '600' }]}>
                            Total Magimai: {formatCurrency(weeklyCycleMagimaiTotal)}
                          </Text>
                        </View>
                      </View>
                      <ChevronRight size={24} color="#f59e0b" />
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* ============================================================== */}
            {/* --- TAB: DAY DETAIL DASHBOARD (Thursday / Friday / etc.) --- */}
            {/* ============================================================== */}
            {activeTab === 'day_detail' && (
              <View style={styles.screenPadding}>
                {/* Back to Home Button */}
                <TouchableOpacity
                  style={styles.backLinkRow}
                  onPress={() => { setActiveTab('home'); setCurrentScreen('dashboard'); }}
                >
                  <ArrowLeft size={18} color="#a855f7" />
                  <Text style={styles.backLinkText}>Back to Schedule</Text>
                </TouchableOpacity>

                <View style={styles.dayBanner}>
                  <View style={[styles.dayBannerBadge, { backgroundColor: getDayColor(selectedDay) }]}>
                    <Text style={styles.dayBannerBadgeText}>{activeDayShort.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.dayBannerTitle}>{activeDayName} Collections</Text>
                </View>

                {/* Day Action Buttons (Now at top) */}
                {currentScreen === 'dashboard' && (
                  <View style={styles.buttonColumn}>
                    <TouchableOpacity
                      style={[styles.actionCardButtonFull, { backgroundColor: getDayColor(selectedDay) }]}
                      onPress={() => {
                        setColSelectedCustomer(null);
                        setColSearchQuery('');
                        setColPaidAmount('');
                        setColDate(getISTDateString());
                        setCurrentScreen('add_collection');
                      }}
                    >
                      <Coins size={18} color="#fff" />
                      <Text style={styles.actionBtnText}>Record Collection Payment</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionCardButtonFull, { backgroundColor: '#3b82f6' }]}
                      onPress={() => {
                        setCustForm({
                          name: '',
                          loanAmount: '',
                          loanDate: getISTDateString()
                        });
                        setCurrentScreen('add_customer');
                      }}
                    >
                      <Plus size={18} color="#fff" />
                      <Text style={styles.actionBtnText}>Add New Customer ({activeDayName.toUpperCase()})</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Add Customer Screen inside Day (Now at top) */}
                {currentScreen === 'add_customer' && (
                  <View style={[styles.sectionCard, { marginTop: 16 }]}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Add Customer for {activeDayName.toUpperCase()}</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Customer Name *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Full Name"
                        placeholderTextColor="#64748b"
                        value={custForm.name}
                        onChangeText={(text) => setCustForm({ ...custForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Amount Given (Loan Amount) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. 10000"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        value={custForm.loanAmount}
                        onChangeText={(text) => setCustForm({ ...custForm, loanAmount: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Magimai Amount</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. 500"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        value={custForm.magimai}
                        onChangeText={(text) => setCustForm({ ...custForm, magimai: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Loan Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={[styles.input, session.role === 'collector' && styles.readOnlyInput]}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#64748b"
                        value={custForm.loanDate}
                        onChangeText={(text) => setCustForm({ ...custForm, loanDate: text })}
                        editable={session.role === 'owner'}
                      />
                      {session.role === 'collector' && (
                        <Text style={[styles.listItemSub, { fontSize: 11, marginTop: 4, color: '#94a3b8' }]}>
                          Date is fixed to Today's Date for Collectors.
                        </Text>
                      )}
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={() => handleSaveCustomer(false)}
                    >
                      <Text style={styles.saveBtnText}>Save Customer</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Edit Customer Screen inside Day (Now at top) */}
                {currentScreen === 'edit_customer' && (
                  <View style={[styles.sectionCard, { marginTop: 16 }]}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Edit Customer for {activeDayName.toUpperCase()}</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Customer Name *</Text>
                      <TextInput
                        style={styles.input}
                        value={custForm.name}
                        onChangeText={(text) => setCustForm({ ...custForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Amount Given (Loan Amount) *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={custForm.loanAmount}
                        onChangeText={(text) => setCustForm({ ...custForm, loanAmount: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Magimai Amount</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="0"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        value={custForm.magimai}
                        onChangeText={(text) => setCustForm({ ...custForm, magimai: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Loan Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={[styles.input, session.role === 'collector' && styles.readOnlyInput]}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#64748b"
                        value={custForm.loanDate}
                        onChangeText={(text) => setCustForm({ ...custForm, loanDate: text })}
                        editable={session.role === 'owner'}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCustomerEdit}
                    >
                      <Text style={styles.saveBtnText}>Update Customer</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Add Collection Screen inside Day (Now at top) */}
                {currentScreen === 'add_collection' && (
                  <View style={[styles.sectionCard, { marginTop: 16 }]}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Record Collection ({activeDayName.toUpperCase()})</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Select Customer *</Text>
                      <View style={styles.searchRow}>
                        <Search size={18} color="#94a3b8" style={styles.searchIconLeft} />
                        <TextInput
                          style={[styles.input, { paddingLeft: 40 }]}
                          placeholder="Type customer name..."
                          placeholderTextColor="#64748b"
                          value={colSearchQuery}
                          onChangeText={handleCollectionSearchChange}
                          returnKeyType="next"
                          onSubmitEditing={() => {
                            if (!colSelectedCustomer && colSuggestions.length > 0) {
                              const exact = colSuggestions.find(
                                c => c.name.toLowerCase() === colSearchQuery.trim().toLowerCase()
                              );
                              const selected = exact || colSuggestions[0];
                              setColSelectedCustomer(selected);
                              setColSearchQuery(selected.name);
                              setColSuggestions([]);
                              setShowColSuggestions(false);
                            }
                            setTimeout(() => colAmountInputRef.current?.focus(), 100);
                          }}
                        />
                      </View>

                      {showColSuggestions && colSuggestions.length > 0 && (
                        <ScrollView style={styles.suggestionsBox} keyboardShouldPersistTaps="handled">
                          {colSuggestions.map(cust => (
                            <TouchableOpacity
                              key={cust.id}
                              style={styles.suggestionItem}
                              onPress={() => {
                                setColSelectedCustomer(cust);
                                setColSearchQuery(cust.name);
                                setColSuggestions([]);
                                setShowColSuggestions(false);
                                setTimeout(() => colAmountInputRef.current?.focus(), 100);
                              }}
                            >
                              <Text style={styles.suggestionName}>{cust.name}</Text>
                              <Text style={styles.suggestionBal}>Balance: {formatCurrency(cust.remainingAmount)}</Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      )}
                    </View>

                    {colSelectedCustomer && (
                      <View style={styles.selectedCustomerBox}>
                        <View style={styles.selectedCustRow}>
                          <Text style={styles.selectedCustLabel}>Customer Selected:</Text>
                          <Text style={styles.selectedCustVal}>{colSelectedCustomer.name}</Text>
                        </View>
                        <View style={styles.selectedCustRow}>
                          <Text style={[styles.selectedCustLabel, { color: '#f59e0b' }]}>Remaining Balance:</Text>
                          <Text style={[styles.selectedCustVal, { color: '#f59e0b' }]}>
                            {formatCurrency(colSelectedCustomer.remainingAmount)}
                          </Text>
                        </View>
                      </View>
                    )}

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Paid Amount (₹) *</Text>
                      <TextInput
                        ref={colAmountInputRef}
                        style={styles.input}
                        placeholder="e.g. 500"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        value={colPaidAmount}
                        onChangeText={setColPaidAmount}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Collection Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={[styles.input, session.role === 'collector' && styles.readOnlyInput]}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#64748b"
                        value={colDate}
                        onChangeText={setColDate}
                        editable={session.role === 'owner'}
                      />
                      {session.role === 'collector' && (
                        <Text style={[styles.listItemSub, { fontSize: 11, marginTop: 4, color: '#94a3b8' }]}>
                          Date is fixed to Today's Date for Collectors.
                        </Text>
                      )}
                    </View>

                    <TouchableOpacity
                      style={[styles.saveBtn, (!colSelectedCustomer || isLoading) && styles.disabledBtn]}
                      onPress={handleSaveCollection}
                      disabled={!colSelectedCustomer || isLoading}
                    >
                      {isLoading
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Text style={styles.saveBtnText}>Save Payment</Text>
                      }
                    </TouchableOpacity>
                  </View>
                )}

                {/* Day Metrics Grid (Moved below buttons/forms) */}
                <View style={styles.statsGrid}>
                  <View style={styles.statCard}>
                    <Text style={styles.statTitle}>Today's Collected</Text>
                    <Text style={[styles.statValue, { color: '#10b981' }]}>{formatCurrency(dayTodaysCollectedTotal)}</Text>
                  </View>

                  <View style={styles.statCard}>
                    <Text style={styles.statTitle}>Today's Amount Given</Text>
                    <Text style={[styles.statValue, { color: '#818cf8' }]}>{formatCurrency(dayTodaysIssuedLoanTotal)}</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.statCard}
                    onPress={() => setCustomerSearch('')}
                  >
                    <Text style={styles.statTitle}>Unpaid Today</Text>
                    <Text style={[styles.statValue, { color: '#ef4444' }]}>{dayUnpaidTodayCustomers.length}</Text>
                  </TouchableOpacity>

                  {/* Owner Only Live Balance Metric */}
                  {session.role === 'owner' && (
                    <View style={styles.statCard}>
                      <Text style={styles.statTitle}>Live Loan Balance</Text>
                      <Text style={[styles.statValue, { color: '#f59e0b' }]}>{formatCurrency(dayTotalRemaining)}</Text>
                    </View>
                  )}
                </View>

                {/* Day Customer List Sub-Tabs */}
                {currentScreen === 'dashboard' && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    <View style={styles.reportSelectorTabs}>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'active' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('active')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'active' && styles.dayReportTabTextActive]}>
                          Active ({activeDayCustomers.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'new' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('new')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'new' && styles.dayReportTabTextActive]}>
                          New ({dayNewCustomers.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'paid' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('paid')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'paid' && styles.dayReportTabTextActive]}>
                          Paid ({dayPaidCustomers.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'unpaid_today' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('unpaid_today')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'unpaid_today' && styles.dayReportTabTextActive]}>
                          Unpaid ({dayUnpaidTodayCustomers.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'baddebt' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('baddebt')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'baddebt' && styles.dayReportTabTextActive]}>
                          Bad Debt ({dayBadDebtCustomers.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, dayCustViewFilter === 'closed' && styles.dayReportTabBtnActive, { paddingHorizontal: 12 }]}
                        onPress={() => setDayCustViewFilter('closed')}
                      >
                        <Text style={[styles.dayReportTabText, dayCustViewFilter === 'closed' && styles.dayReportTabTextActive]}>
                          Closed ({closedDayCustomers.length})
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </ScrollView>
                )}

                {/* Day Customer List (Tab Filtered) */}
                {currentScreen === 'dashboard' && (() => {
                  let targetList = [];
                  let emptyMsg = '';
                  if (dayCustViewFilter === 'active') {
                    targetList = activeDayCustomers;
                    emptyMsg = `No active customers registered for ${activeDayName}.`;
                  } else if (dayCustViewFilter === 'new') {
                    targetList = dayNewCustomers;
                    emptyMsg = `No new customers added this week for ${activeDayName}.`;
                  } else if (dayCustViewFilter === 'paid') {
                    targetList = dayPaidCustomers;
                    emptyMsg = `No customers have paid this week for ${activeDayName}.`;
                  } else if (dayCustViewFilter === 'unpaid_today') {
                    targetList = dayUnpaidTodayCustomers;
                    emptyMsg = `All customers paid today for ${activeDayName}.`;
                  } else if (dayCustViewFilter === 'baddebt') {
                    targetList = dayBadDebtCustomers;
                    emptyMsg = `No bad debt customers for ${activeDayName}.`;
                  } else if (dayCustViewFilter === 'closed') {
                    targetList = closedDayCustomers;
                    emptyMsg = `No closed customer records for ${activeDayName}.`;
                  }

                  const filteredTargetList = targetList.filter((c) => {
                    if (!dayCustSearch.trim()) return true;
                    return (c.name || '').toLowerCase().includes(dayCustSearch.trim().toLowerCase());
                  });

                  return (
                    <View style={[styles.sectionCard, { marginTop: 8 }]}>
                      <Text style={styles.cardHeader}>
                        {activeDayName.toUpperCase()} - {dayCustViewFilter.replace('_', ' ').toUpperCase()} ({filteredTargetList.length}{dayCustSearch.trim() ? ` / ${targetList.length}` : ''})
                      </Text>

                      {/* Search Bar scoped strictly to current tab */}
                      <View style={[styles.searchRow, { marginBottom: 12, backgroundColor: '#1e1145', borderColor: '#4c1d95', borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' }]}>
                        <Search size={18} color="#94a3b8" />
                        <TextInput
                          style={[styles.input, { flex: 1, borderWidth: 0, color: '#fff', paddingLeft: 10, height: 42 }]}
                          placeholder={`Search ${dayCustViewFilter.replace('_', ' ')} customers...`}
                          placeholderTextColor="#64748b"
                          value={dayCustSearch}
                          onChangeText={setDayCustSearch}
                        />
                        {dayCustSearch.length > 0 && (
                          <TouchableOpacity onPress={() => setDayCustSearch('')} style={{ padding: 6 }}>
                            <X size={16} color="#94a3b8" />
                          </TouchableOpacity>
                        )}
                      </View>

                      {filteredTargetList.length === 0 ? (
                        <View style={styles.emptyState}>
                          {targetList.length === 0 ? (
                            <>
                              <Users size={32} color="#64748b" />
                              <Text style={styles.emptyStateText}>{emptyMsg}</Text>
                            </>
                          ) : (
                            <>
                              <Search size={32} color="#64748b" />
                              <Text style={styles.emptyStateText}>
                                No {dayCustViewFilter.replace('_', ' ')} customers found matching "{dayCustSearch}".
                              </Text>
                            </>
                          )}
                        </View>
                      ) : (
                        filteredTargetList.map((cust) => {
                          const isPaidToday = dayPaidCustomerIds.has(cust.id);
                          const custWeeklyCollections = (collections || []).filter(c => 
                            isSameCustomer(c, cust, selectedDay) && c.collectionDate >= cycleStartDate
                          );
                          const weeklyCustPaid = custWeeklyCollections.reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);
                          const totalCustPaid = Number(cust.paidAmount || (Number(cust.loanAmount || 0) - Number(cust.remainingAmount || 0)));

                          return (
                            <TouchableOpacity
                              key={cust.id}
                              style={styles.listItem}
                              onPress={() => openCustomerHistory(cust)}
                              activeOpacity={0.7}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.listItemTitle, { color: getDayColor(selectedDay) }]}>{cust.name}</Text>
                                <Text style={styles.listItemSub}>
                                  Loan Date: {cust.loanDate || cust.loandate || 'N/A'} • Total Loan: {formatCurrency(cust.loanAmount)}
                                  {cust.magimai ? ` • Magimai: ${formatCurrency(cust.magimai)}` : ''}
                                </Text>
                                <Text style={[styles.listItemSub, { color: '#a855f7', fontWeight: 'bold', marginTop: 1 }]}>
                                  Week Paid: {formatCurrency(weeklyCustPaid)} • Total Paid: {formatCurrency(totalCustPaid)}
                                </Text>
                                <Text style={[styles.listItemSub, isPaidToday ? { color: '#10b981' } : { color: '#ef4444' }, { marginTop: 1 }]}>
                                  {isPaidToday ? '✓ Paid This Week' : '✗ Not Paid This Week'} • Remaining: {formatCurrency(cust.remainingAmount)}
                                </Text>
                              </View>

                              <View style={styles.rowActions}>
                                <TouchableOpacity
                                  style={styles.listMakeEntryBtn}
                                  onPress={() => handleMakeEntryForCustomer(cust)}
                                >
                                  <Coins size={14} color="#fff" />
                                </TouchableOpacity>
                                {session.role === 'owner' && (
                                  <TouchableOpacity
                                    style={styles.listEditBtn}
                                    onPress={() => openEditCustomer(selectedDay, cust)}
                                  >
                                    <Edit3 size={14} color="#fff" />
                                  </TouchableOpacity>
                                )}
                                {session.role === 'owner' && (
                                  <TouchableOpacity
                                    style={styles.colDelBtn}
                                    onPress={() => handleDeleteCustomer(selectedDay, cust.id)}
                                  >
                                    <Trash2 size={14} color="#fff" />
                                  </TouchableOpacity>
                                )}
                              </View>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  );
                })()}
              </View>
            )}

            {/* ============================================================== */}
            {/* --- TAB: OVERALL VIEW (OWNER ONLY) --- */}
            {/* ============================================================== */}
            {activeTab === 'overall' && session.role === 'owner' && (
              <View style={styles.screenPadding}>
                {currentScreen === 'dashboard' && (
                  <View>
                    <TouchableOpacity
                      style={styles.backLinkRow}
                      onPress={() => { setActiveTab('home'); setCurrentScreen('dashboard'); }}
                    >
                      <ArrowLeft size={18} color="#a855f7" />
                      <Text style={styles.backLinkText}>Back to Home Schedule</Text>
                    </TouchableOpacity>

                    <Text style={styles.screenHeading}>Overall Master Ledger</Text>

                    {/* Overall Master Metrics */}
                    <View style={styles.statsGrid}>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Today's Given</Text>
                        <Text style={[styles.statValue, { color: '#818cf8' }]}>{formatCurrency(overallTodaysIssuedLoanTotal)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Today's Collected</Text>
                        <Text style={[styles.statValue, { color: '#10b981' }]}>{formatCurrency(overallTodaysCollectedTotal)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Total Outstanding</Text>
                        <Text style={[styles.statValue, { color: '#f59e0b' }]}>{formatCurrency(overallTotalOutstandingPending)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Weekly Given (Thu-Tue)</Text>
                        <Text style={[styles.statValue, { color: '#c084fc' }]}>{formatCurrency(weeklyCycleIssuedLoanTotal)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Weekly Collected (Thu-Tue)</Text>
                        <Text style={[styles.statValue, { color: '#34d399' }]}>{formatCurrency(weeklyCycleCollectedTotal)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Weekly Magimai (Thu-Tue)</Text>
                        <Text style={[styles.statValue, { color: '#ec4899' }]}>{formatCurrency(weeklyCycleMagimaiTotal)}</Text>
                      </View>
                      <View style={styles.statCard}>
                        <Text style={styles.statTitle}>Overall Magimai</Text>
                        <Text style={[styles.statValue, { color: '#f43f5e' }]}>{formatCurrency(overallMagimaiTotal)}</Text>
                      </View>
                    </View>

                    {/* Master Customer List across all 6 days */}
                    <View style={[styles.sectionCard, { marginTop: 16 }]}>
                      <Text style={styles.cardHeader}>All Customers across 6 Days ({overallCustomers.length})</Text>

                      {overallCustomers.length === 0 ? (
                        <View style={styles.emptyState}>
                          <Users size={32} color="#64748b" />
                          <Text style={styles.emptyStateText}>No customers found in system.</Text>
                        </View>
                      ) : (
                        overallCustomers.map((cust) => {
                          const dayColor = getDayColor(cust.dayName);
                          return (
                            <TouchableOpacity
                              key={`${cust.dayName}-${cust.id}`}
                              style={styles.listItem}
                              onPress={() => openCustomerHistory(cust)}
                              activeOpacity={0.7}
                            >
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={[styles.listItemTitle, { color: dayColor }]}>{cust.name}</Text>
                                  <View style={[styles.dayPill, { backgroundColor: dayColor }]}>
                                    <Text style={styles.dayPillText}>{cust.dayName.toUpperCase()}</Text>
                                  </View>
                                </View>
                                <Text style={styles.listItemSub}>
                                  Loan Date: {cust.loanDate || cust.loandate || 'N/A'} • Loan Issued: {formatCurrency(cust.loanAmount)}
                                  {cust.magimai ? ` • Magimai: ${formatCurrency(cust.magimai)}` : ''}
                                </Text>
                                <Text style={[styles.listItemSub, { color: '#f59e0b' }]}>
                                  Remaining: {formatCurrency(cust.remainingAmount)} • Status: {cust.status}
                                </Text>
                              </View>

                              <View style={styles.rowActions}>
                                <TouchableOpacity
                                  style={styles.listMakeEntryBtn}
                                  onPress={() => handleMakeEntryForCustomer(cust)}
                                >
                                  <Coins size={14} color="#fff" />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.listEditBtn}
                                  onPress={() => openEditCustomer(cust.dayName, cust)}
                                >
                                  <Edit3 size={14} color="#fff" />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.colDelBtn}
                                  onPress={() => handleDeleteCustomer(cust.dayName, cust.id)}
                                >
                                  <Trash2 size={14} color="#fff" />
                                </TouchableOpacity>
                              </View>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  </View>
                )}

                {currentScreen === 'edit_customer' && (
                  <View style={styles.sectionCard}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Edit Customer ({selectedDay.toUpperCase()})</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Customer Name *</Text>
                      <TextInput
                        style={styles.input}
                        value={custForm.name}
                        onChangeText={(text) => setCustForm({ ...custForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Amount Given (Loan Amount) *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={custForm.loanAmount}
                        onChangeText={(text) => setCustForm({ ...custForm, loanAmount: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Magimai Amount</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="0"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        value={custForm.magimai}
                        onChangeText={(text) => setCustForm({ ...custForm, magimai: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Loan Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={[styles.input, session.role === 'collector' && styles.readOnlyInput]}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#64748b"
                        value={custForm.loanDate}
                        onChangeText={(text) => setCustForm({ ...custForm, loanDate: text })}
                        editable={session.role === 'owner'}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCustomerEdit}
                    >
                      <Text style={styles.saveBtnText}>Update Customer</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ============================================================== */}
            {/* --- TAB: COLLECTORS VIEW (OWNER ONLY) --- */}
            {/* ============================================================== */}
            {activeTab === 'collectors' && session.role === 'owner' && (
              <View style={styles.screenPadding}>
                {currentScreen === 'dashboard' && (
                  <View>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={styles.screenHeading}>Cash Collectors</Text>
                      <TouchableOpacity
                        style={styles.fab}
                        onPress={() => {
                          setCollForm({
                            name: '',
                            phone: '',
                            username: '',
                            password: '',
                            confirmPassword: '',
                            status: 'Active'
                          });
                          setCurrentScreen('add_collector');
                        }}
                      >
                        <Plus size={20} color="#fff" />
                      </TouchableOpacity>
                    </View>

                    <View style={[styles.searchRow, { marginBottom: 16 }]}>
                      <Search size={18} color="#94a3b8" style={styles.searchIconLeft} />
                      <TextInput
                        style={[styles.input, { paddingLeft: 40 }]}
                        placeholder="Search collectors by name..."
                        placeholderTextColor="#64748b"
                        value={collectorSearch}
                        onChangeText={setCollectorSearch}
                      />
                    </View>

                    <View style={styles.sectionCard}>
                      <Text style={styles.cardHeader}>Active Collectors ({filteredCollectors.length})</Text>
                      {filteredCollectors.length === 0 ? (
                        <View style={styles.emptyState}>
                          <Users size={32} color="#64748b" />
                          <Text style={styles.emptyStateText}>No collectors registered yet.</Text>
                        </View>
                      ) : (
                        filteredCollectors.map(coll => (
                          <View key={coll.id} style={styles.listItem}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.listItemTitle}>{coll.name}</Text>
                              <Text style={styles.listItemSub}>
                                User: {coll.username} • Phone: {coll.phone} • Status: {coll.status}
                              </Text>
                            </View>

                            <View style={styles.rowActions}>
                              <TouchableOpacity
                                style={styles.listEditBtn}
                                onPress={() => openEditCollector(coll)}
                              >
                                <Edit3 size={14} color="#fff" />
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.listDelBtn}
                                onPress={() => handleDeleteCollector(coll.id)}
                              >
                                <Trash2 size={14} color="#fff" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                )}

                {/* ADD COLLECTOR SCREEN */}
                {currentScreen === 'add_collector' && (
                  <View style={styles.sectionCard}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Add Cash Collector</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Collector Full Name *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. Arun Prasad"
                        placeholderTextColor="#64748b"
                        value={collForm.name}
                        onChangeText={(text) => setCollForm({ ...collForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Mobile Number *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="10-digit mobile"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        maxLength={10}
                        value={collForm.phone}
                        onChangeText={(text) => setCollForm({ ...collForm, phone: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>System Username *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Unique login ID"
                        placeholderTextColor="#64748b"
                        autoCapitalize="none"
                        value={collForm.username}
                        onChangeText={(text) => setCollForm({ ...collForm, username: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>System Password *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={collForm.password}
                        onChangeText={(text) => setCollForm({ ...collForm, password: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Confirm Password *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Retype password"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={collForm.confirmPassword}
                        onChangeText={(text) => setCollForm({ ...collForm, confirmPassword: text })}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCollector}
                    >
                      <Text style={styles.saveBtnText}>Save Collector</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* EDIT COLLECTOR SCREEN */}
                {currentScreen === 'edit_collector' && (
                  <View style={styles.sectionCard}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Edit Collector Profile</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Full Name *</Text>
                      <TextInput
                        style={styles.input}
                        value={collForm.name}
                        onChangeText={(text) => setCollForm({ ...collForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Mobile Number *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        maxLength={10}
                        value={collForm.phone}
                        onChangeText={(text) => setCollForm({ ...collForm, phone: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>System Username *</Text>
                      <TextInput
                        style={styles.input}
                        autoCapitalize="none"
                        value={collForm.username}
                        onChangeText={(text) => setCollForm({ ...collForm, username: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Status (Active / Inactive)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Active or Inactive"
                        placeholderTextColor="#64748b"
                        value={collForm.status}
                        onChangeText={(text) => setCollForm({ ...collForm, status: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>New Password (Optional)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Leave blank to keep current"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={collForm.password}
                        onChangeText={(text) => setCollForm({ ...collForm, password: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Confirm New Password</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Retype new password"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={collForm.confirmPassword}
                        onChangeText={(text) => setCollForm({ ...collForm, confirmPassword: text })}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCollectorEdit}
                    >
                      <Text style={styles.saveBtnText}>Save Changes</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ============================================================== */}
            {/* --- TAB: REPORTS VIEW --- */}
            {/* ============================================================== */}
            {activeTab === 'reports' && (
              <View style={styles.screenPadding}>
                {currentScreen === 'dashboard' && (
                  <View>
                    <Text style={styles.screenHeading}>Collections Reports</Text>

                    {/* Period Tabs */}
                    <View style={[styles.reportSelectorTabs, { marginBottom: 12 }]}>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, reportPeriod === 'today' && styles.dayReportTabBtnActive]}
                        onPress={() => setReportPeriod('today')}
                      >
                        <Text style={[styles.dayReportTabText, reportPeriod === 'today' && styles.dayReportTabTextActive]}>
                          Today
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, reportPeriod === 'this_week' && styles.dayReportTabBtnActive]}
                        onPress={() => setReportPeriod('this_week')}
                      >
                        <Text style={[styles.dayReportTabText, reportPeriod === 'this_week' && styles.dayReportTabTextActive]}>
                          This Week
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, reportPeriod === 'last_week' && styles.dayReportTabBtnActive]}
                        onPress={() => setReportPeriod('last_week')}
                      >
                        <Text style={[styles.dayReportTabText, reportPeriod === 'last_week' && styles.dayReportTabTextActive]}>
                          Last Week
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, reportPeriod === 'custom' && styles.dayReportTabBtnActive]}
                        onPress={() => setReportPeriod('custom')}
                      >
                        <Text style={[styles.dayReportTabText, reportPeriod === 'custom' && styles.dayReportTabTextActive]}>
                          Customize
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dayReportTabBtn, reportPeriod === 'all' && styles.dayReportTabBtnActive]}
                        onPress={() => setReportPeriod('all')}
                      >
                        <Text style={[styles.dayReportTabText, reportPeriod === 'all' && styles.dayReportTabTextActive]}>
                          All
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Custom Date Filters */}
                    {reportPeriod === 'custom' && (
                      <View style={[styles.sectionCard, { marginBottom: 12 }]}>
                        <View style={styles.formGroup}>
                          <Text style={styles.label}>Start Date (YYYY-MM-DD) *</Text>
                          <TextInput
                            style={styles.input}
                            value={reportStartDate}
                            onChangeText={setReportStartDate}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor="#64748b"
                          />
                        </View>
                        <View style={styles.formGroup}>
                          <Text style={styles.label}>End Date (YYYY-MM-DD) *</Text>
                          <TextInput
                            style={styles.input}
                            value={reportEndDate}
                            onChangeText={setReportEndDate}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor="#64748b"
                          />
                        </View>
                      </View>
                    )}

                    <View style={styles.sectionCard}>
                      <View style={styles.reportSummaryHeader}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sectionTitle}>
                            {reportPeriod === 'today' && "Today's Collections"}
                            {reportPeriod === 'this_week' && "This Week's Collections"}
                            {reportPeriod === 'last_week' && "Last Week's Collections"}
                            {reportPeriod === 'custom' && "Customized Collections"}
                            {reportPeriod === 'all' && "All Collections"}
                          </Text>
                          <Text style={styles.reportHeaderVal}>{formatCurrency(filteredCollectionsTotal)}</Text>
                        </View>

                        {/* Export PDF and Excel Buttons */}
                        {filteredCollections.length > 0 && (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <TouchableOpacity
                              style={[styles.actionPdfBtn, { backgroundColor: '#ef4444', marginRight: 8 }]}
                              onPress={exportReportToPDF}
                            >
                              <FileText size={15} color="#fff" />
                              <Text style={styles.actionPdfBtnText}>PDF</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[styles.actionPdfBtn, { backgroundColor: '#10b981' }]}
                              onPress={exportReportToExcel}
                            >
                              <Share2 size={15} color="#fff" />
                              <Text style={styles.actionPdfBtnText}>Excel</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>

                      {filteredCollections.length === 0 ? (
                        <View style={styles.emptyState}>
                          <Clock size={32} color="#64748b" />
                          <Text style={styles.emptyStateText}>No collection logs recorded for this period.</Text>
                        </View>
                      ) : (
                        filteredCollections.map((col) => {
                          const dayColor = getDayColor(col.dayName);
                          return (
                            <View key={col.id} style={styles.listItem}>
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <Text style={[styles.listItemTitle, { color: dayColor }]}>{col.customerName}</Text>
                                  <View style={[styles.dayPill, { backgroundColor: dayColor }]}>
                                    <Text style={styles.dayPillText}>{col.dayName?.toUpperCase()}</Text>
                                  </View>
                                </View>
                                <Text style={styles.listItemSub}>
                                  By: {col.collectedBy} • {col.collectionDate} {col.createdTime}
                                </Text>
                              </View>

                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={[styles.listItemAmtCollected, { color: dayColor }]}>+{formatCurrency(col.collectedAmount)}</Text>
                                {session.role === 'owner' && (
                                  <View style={[styles.rowActions, { marginTop: 4 }]}>
                                    <TouchableOpacity
                                      style={[styles.listEditBtn, { padding: 6, marginRight: 4 }]}
                                      onPress={() => {
                                        setSelectedCollectionId(col.id);
                                        setEditColAmount(String(col.collectedAmount));
                                        setEditColDate(col.collectionDate);
                                        setCurrentScreen('edit_collection');
                                      }}
                                    >
                                      <Edit3 size={12} color="#fff" />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      style={styles.colDelBtn}
                                      onPress={() => handleDeleteCollection(col.id)}
                                    >
                                      <Trash2 size={12} color="#fff" />
                                    </TouchableOpacity>
                                  </View>
                                )}
                              </View>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </View>
                )}

                {currentScreen === 'edit_collection' && (
                  <View style={styles.sectionCard}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Edit Collection Entry</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Collected Amount (₹) *</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={editColAmount}
                        onChangeText={setEditColAmount}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Collection Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={styles.input}
                        value={editColDate}
                        onChangeText={setEditColDate}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveCollectionEdit}
                    >
                      <Text style={styles.saveBtnText}>Update Payment</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ============================================================== */}
            {/* --- TAB: PROFILE VIEW --- */}
            {/* ============================================================== */}
            {activeTab === 'profile' && (
              <View style={styles.screenPadding}>
                {currentScreen === 'dashboard' && (
                  <View>
                    <Text style={styles.screenHeading}>Account Profile</Text>

                    <View style={styles.sectionCard}>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>User Name:</Text>
                        <Text style={styles.detailVal}>{session.name}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Role:</Text>
                        <Text style={[styles.detailVal, { color: '#10b981', fontWeight: 'bold' }]}>{session.role.toUpperCase()}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Username:</Text>
                        <Text style={styles.detailVal}>{session.username}</Text>
                      </View>
                    </View>

                    {/* Change Password Card */}
                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>Change Password</Text>

                      <View style={styles.formGroup}>
                        <Text style={styles.label}>Current Password *</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="Enter current password"
                          placeholderTextColor="#64748b"
                          secureTextEntry
                          value={currentPassword}
                          onChangeText={setCurrentPassword}
                        />
                      </View>

                      <View style={styles.formGroup}>
                        <Text style={styles.label}>New Password *</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="Enter new password"
                          placeholderTextColor="#64748b"
                          secureTextEntry
                          value={newPassword}
                          onChangeText={setNewPassword}
                        />
                      </View>

                      <View style={styles.formGroup}>
                        <Text style={styles.label}>Confirm New Password *</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="Confirm new password"
                          placeholderTextColor="#64748b"
                          secureTextEntry
                          value={confirmPassword}
                          onChangeText={setConfirmPassword}
                        />
                      </View>

                      <TouchableOpacity
                        style={styles.saveBtn}
                        onPress={handleChangePassword}
                      >
                        <Text style={styles.saveBtnText}>Update Password</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Owner-only Register Owner Button */}
                    {session.role === 'owner' && (
                      <TouchableOpacity
                        style={[styles.primaryBtn, { backgroundColor: '#7e22ce', marginBottom: 16 }]}
                        onPress={() => {
                          setOwnerForm({
                            name: '',
                            phone: '',
                            username: '',
                            password: '',
                            confirmPassword: ''
                          });
                          setCurrentScreen('add_owner');
                        }}
                      >
                        <UserCheck size={18} color="#fff" style={{ marginRight: 8 }} />
                        <Text style={styles.primaryBtnText}>Register New Owner Credentials</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.logoutFullBtn} onPress={handleLogout}>
                      <LogOut size={18} color="#ffffff" style={{ marginRight: 8 }} />
                      <Text style={styles.logoutFullBtnText}>Logout Account</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {currentScreen === 'add_owner' && (
                  <View style={styles.sectionCard}>
                    <View style={styles.backTitleRow}>
                      <TouchableOpacity onPress={() => setCurrentScreen('dashboard')} style={styles.backBtn}>
                        <ArrowLeft size={18} color="#a855f7" />
                      </TouchableOpacity>
                      <Text style={styles.sectionTitle}>Add New Owner</Text>
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Owner Full Name *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. Mariappan"
                        placeholderTextColor="#64748b"
                        value={ownerForm.name}
                        onChangeText={(text) => setOwnerForm({ ...ownerForm, name: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Mobile Number *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="10-digit mobile"
                        placeholderTextColor="#64748b"
                        keyboardType="numeric"
                        maxLength={10}
                        value={ownerForm.phone}
                        onChangeText={(text) => setOwnerForm({ ...ownerForm, phone: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>System Username *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Unique owner login ID"
                        placeholderTextColor="#64748b"
                        autoCapitalize="none"
                        value={ownerForm.username}
                        onChangeText={(text) => setOwnerForm({ ...ownerForm, username: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>System Password *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={ownerForm.password}
                        onChangeText={(text) => setOwnerForm({ ...ownerForm, password: text })}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.label}>Confirm Password *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Retype password"
                        placeholderTextColor="#64748b"
                        secureTextEntry
                        value={ownerForm.confirmPassword}
                        onChangeText={(text) => setOwnerForm({ ...ownerForm, confirmPassword: text })}
                      />
                    </View>

                    <TouchableOpacity
                      style={styles.saveBtn}
                      onPress={handleSaveOwner}
                    >
                      <Text style={styles.saveBtnText}>Save Owner Credentials</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

          </ScrollView>

          {/* --- BOTTOM NAVIGATION BAR --- */}
          <View style={styles.bottomNav}>
            <TouchableOpacity
              style={[styles.navItem, activeTab === 'home' && styles.navItemActive]}
              onPress={() => { setActiveTab('home'); setCurrentScreen('dashboard'); }}
            >
              <Calendar size={20} color={activeTab === 'home' ? '#a855f7' : '#94a3b8'} />
              <Text style={[styles.navText, activeTab === 'home' && styles.navTextActive]}>Schedule</Text>
            </TouchableOpacity>

            {session.role === 'owner' && (
              <TouchableOpacity
                style={[styles.navItem, activeTab === 'overall' && styles.navItemActive]}
                onPress={() => { setActiveTab('overall'); setCurrentScreen('dashboard'); }}
              >
                <Layers size={20} color={activeTab === 'overall' ? '#a855f7' : '#94a3b8'} />
                <Text style={[styles.navText, activeTab === 'overall' && styles.navTextActive]}>Overall</Text>
              </TouchableOpacity>
            )}

            {session.role === 'owner' && (
              <TouchableOpacity
                style={[styles.navItem, activeTab === 'collectors' && styles.navItemActive]}
                onPress={() => { setActiveTab('collectors'); setCurrentScreen('dashboard'); }}
              >
                <UserCheck size={20} color={activeTab === 'collectors' ? '#a855f7' : '#94a3b8'} />
                <Text style={[styles.navText, activeTab === 'collectors' && styles.navTextActive]}>Collectors</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.navItem, activeTab === 'reports' && styles.navItemActive]}
              onPress={() => { setActiveTab('reports'); }}
            >
              <ClipboardList size={20} color={activeTab === 'reports' ? '#a855f7' : '#94a3b8'} />
              <Text style={[styles.navText, activeTab === 'reports' && styles.navTextActive]}>Reports</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.navItem, activeTab === 'profile' && styles.navItemActive]}
              onPress={() => { setActiveTab('profile'); }}
            >
              <UserIcon size={20} color={activeTab === 'profile' ? '#a855f7' : '#94a3b8'} />
              <Text style={[styles.navText, activeTab === 'profile' && styles.navTextActive]}>Profile</Text>
            </TouchableOpacity>
          </View>

          {/* Customer Payment History Modal */}
          <Modal
            visible={historyModalVisible}
            animationType="slide"
            transparent={true}
            onRequestClose={() => setHistoryModalVisible(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>{historyCustomer?.name || 'Customer'}</Text>
                    <Text style={styles.modalSub}>
                      {DAYS_CONFIG.find(d => d.key === (historyCustomer?.dayName || selectedDay)?.toLowerCase())?.label || historyCustomer?.dayName || selectedDay} Collections
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setHistoryModalVisible(false)} style={styles.modalCloseBtn}>
                    <X size={20} color="#94a3b8" />
                  </TouchableOpacity>
                </View>

                {historyCustomer && (() => {
                  const custLogs = (collections || []).filter(c => 
                    isSameCustomer(c, historyCustomer, selectedDay)
                  );
                  const hWeeklyPaid = custLogs
                    .filter(c => c && c.collectionDate >= cycleStartDate)
                    .reduce((sum, c) => sum + Number(c.collectedAmount || 0), 0);
                  const hTotalPaid = Number(historyCustomer.paidAmount || (Number(historyCustomer.loanAmount || 0) - Number(historyCustomer.remainingAmount || 0)));

                  return (
                    <ScrollView style={{ maxHeight: 450 }} keyboardShouldPersistTaps="handled">
                      {/* Customer Loan Summary Grid */}
                      <View style={styles.historyStatsCard}>
                        <View style={styles.historyStatRow}>
                          <Text style={styles.historyStatLabel}>Loan Amount:</Text>
                          <Text style={styles.historyStatVal}>{formatCurrency(historyCustomer.loanAmount)}</Text>
                        </View>
                        <View style={styles.historyStatRow}>
                          <Text style={styles.historyStatLabel}>Loan Date:</Text>
                          <Text style={styles.historyStatVal}>{historyCustomer.loanDate || historyCustomer.loandate || 'N/A'}</Text>
                        </View>
                        <View style={styles.historyStatRow}>
                          <Text style={styles.historyStatLabel}>This Week Paid:</Text>
                          <Text style={[styles.historyStatVal, { color: '#a855f7' }]}>{formatCurrency(hWeeklyPaid)}</Text>
                        </View>
                        <View style={styles.historyStatRow}>
                          <Text style={styles.historyStatLabel}>Total Paid:</Text>
                          <Text style={[styles.historyStatVal, { color: '#10b981' }]}>{formatCurrency(hTotalPaid)}</Text>
                        </View>
                        <View style={styles.historyStatRow}>
                          <Text style={styles.historyStatLabel}>Remaining Balance:</Text>
                          <Text style={[styles.historyStatVal, { color: '#f59e0b' }]}>{formatCurrency(historyCustomer.remainingAmount)}</Text>
                        </View>
                      </View>

                      {/* Customer Actions: Make Entry, Edit, Delete */}
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 }}>
                        <TouchableOpacity
                          style={[styles.saveBtn, { flex: 1, backgroundColor: '#10b981', marginTop: 0, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }]}
                          onPress={() => handleMakeEntryForCustomer(historyCustomer)}
                        >
                          <Coins size={16} color="#fff" style={{ marginRight: 6 }} />
                          <Text style={[styles.actionBtnText, { fontWeight: 'bold' }]}>Make Entry</Text>
                        </TouchableOpacity>

                        {session.role === 'owner' && (
                          <>
                            <TouchableOpacity
                              style={[styles.saveBtn, { backgroundColor: '#3b82f6', marginTop: 0, paddingVertical: 12, paddingHorizontal: 16 }]}
                              onPress={() => {
                                setHistoryModalVisible(false);
                                openEditCustomer(historyCustomer.dayName || selectedDay, historyCustomer);
                              }}
                            >
                              <Edit3 size={16} color="#fff" />
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={[styles.saveBtn, { backgroundColor: '#ef4444', marginTop: 0, paddingVertical: 12, paddingHorizontal: 16 }]}
                              onPress={() => {
                                setHistoryModalVisible(false);
                                handleDeleteCustomer(historyCustomer.dayName || selectedDay, historyCustomer.id);
                              }}
                            >
                              <Trash2 size={16} color="#fff" />
                            </TouchableOpacity>
                          </>
                        )}
                      </View>

                      <Text style={[styles.sectionTitle, { fontSize: 14, marginTop: 8, marginBottom: 8 }]}>
                        Payment History Records ({custLogs.length})
                      </Text>

                      {custLogs.length === 0 ? (
                        <View style={styles.emptyState}>
                          <Clock size={28} color="#64748b" />
                          <Text style={styles.emptyStateText}>No collection entries recorded yet.</Text>
                        </View>
                      ) : (
                        custLogs.map((log) => (
                          <View key={log.id} style={styles.historyLogItem}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.historyLogDate}>{log.collectionDate} {log.createdTime || ''}</Text>
                              <Text style={styles.historyLogBy}>Collected by: {log.collectedBy || 'Collector'}</Text>
                            </View>
                            <Text style={styles.historyLogAmt}>+{formatCurrency(log.collectedAmount)}</Text>
                          </View>
                        ))
                      )}
                    </ScrollView>
                  );
                })()}
              </View>
            </View>
          </Modal>
        </View>
      )}
    </SafeAreaView>
  );
}

// --- DESIGNS & STYLES (LIGHT PURPLE / VIOLET SOFT DARK THEME) ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2e1065'
  },
  appWrapper: {
    flex: 1,
    backgroundColor: '#2e1065'
  },
  toast: {
    position: 'absolute',
    top: 50,
    left: 20,
    right: 20,
    zIndex: 9999,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5
  },
  toastSuccess: {
    backgroundColor: '#7e22ce'
  },
  toastError: {
    backgroundColor: '#b91c1c'
  },
  toastText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center'
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(46, 16, 101, 0.75)',
    zIndex: 999,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#2e1065'
  },
  loginCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#3b0764',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#7e22ce',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 20
  },
  appLogo: {
    width: 72,
    height: 72,
    borderRadius: 16,
    marginBottom: 10
  },
  appNameText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  appSubtitleText: {
    fontSize: 12,
    color: '#e9d5ff',
    marginTop: 2
  },
  roleToggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#2e1065',
    borderRadius: 8,
    padding: 4,
    marginBottom: 20
  },
  roleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 6
  },
  roleBtnActive: {
    backgroundColor: '#a855f7'
  },
  roleBtnText: {
    color: '#d8b4fe',
    fontSize: 13,
    fontWeight: 'bold'
  },
  roleBtnTextActive: {
    color: '#ffffff'
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#3b0764',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#7e22ce'
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 8,
    marginRight: 10
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold'
  },
  headerSub: {
    color: '#e9d5ff',
    fontSize: 11
  },
  headerLogoutBtn: {
    backgroundColor: '#581c87',
    padding: 8,
    borderRadius: 8
  },
  mainScroll: {
    flex: 1
  },
  screenPadding: {
    padding: 16
  },
  screenHeading: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 16
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between'
  },
  dayCard: {
    width: '48%',
    backgroundColor: '#3b0764',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4
  },
  dayCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  dayBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  dayBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold'
  },
  dayCardTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4
  },
  dayCardSub: {
    color: '#e9d5ff',
    fontSize: 12
  },
  overallCard: {
    backgroundColor: '#3b0764',
    borderRadius: 14,
    padding: 18,
    borderWidth: 2,
    borderColor: '#f59e0b',
    marginTop: 8
  },
  overallCardRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  overallCardTitle: {
    color: '#f59e0b',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4
  },
  overallCardSub: {
    color: '#e9d5ff',
    fontSize: 12
  },
  backLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14
  },
  backLinkText: {
    color: '#a855f7',
    fontWeight: 'bold',
    marginLeft: 6,
    fontSize: 14
  },
  dayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16
  },
  dayBannerBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 10
  },
  dayBannerBadgeText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  dayBannerTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold'
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between'
  },
  statCard: {
    width: '48%',
    backgroundColor: '#3b0764',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#7e22ce'
  },
  statTitle: {
    color: '#e9d5ff',
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: 6
  },
  statValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold'
  },
  buttonColumn: {
    flexDirection: 'column',
    marginTop: 4
  },
  actionCardButtonFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    marginBottom: 12
  },
  actionBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
    marginLeft: 8
  },
  sectionCard: {
    backgroundColor: '#3b0764',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#7e22ce'
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 14
  },
  cardHeader: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 12
  },
  formGroup: {
    marginBottom: 14
  },
  label: {
    color: '#e9d5ff',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 6,
    textTransform: 'uppercase'
  },
  input: {
    backgroundColor: '#2e1065',
    borderWidth: 1,
    borderColor: '#7e22ce',
    borderRadius: 8,
    padding: 12,
    color: '#ffffff',
    fontSize: 14
  },
  readOnlyInput: {
    backgroundColor: '#581c87',
    color: '#e9d5ff'
  },
  primaryBtn: {
    backgroundColor: '#a855f7',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 10
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold'
  },
  saveBtn: {
    backgroundColor: '#a855f7',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 10
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold'
  },
  disabledBtn: {
    opacity: 0.5
  },
  searchRow: {
    position: 'relative',
    justifyContent: 'center'
  },
  searchIconLeft: {
    position: 'absolute',
    left: 12,
    zIndex: 1
  },
  suggestionsBox: {
    backgroundColor: '#2e1065',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#7e22ce',
    marginTop: 4,
    maxHeight: 160
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#3b0764',
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  suggestionName: {
    color: '#ffffff',
    fontWeight: 'bold'
  },
  suggestionBal: {
    color: '#f59e0b',
    fontSize: 12
  },
  selectedCustomerBox: {
    backgroundColor: '#2e1065',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#a855f7',
    marginBottom: 14
  },
  selectedCustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4
  },
  selectedCustLabel: {
    color: '#e9d5ff',
    fontSize: 12
  },
  selectedCustVal: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#581c87'
  },
  listItemTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold'
  },
  listItemSub: {
    color: '#e9d5ff',
    fontSize: 12,
    marginTop: 4
  },
  listItemAmtCollected: {
    fontWeight: 'bold',
    fontSize: 15
  },
  dayPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8
  },
  dayPillText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 'bold'
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 30
  },
  emptyStateText: {
    color: '#e9d5ff',
    fontSize: 14,
    marginTop: 8
  },
  backTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14
  },
  backBtn: {
    paddingRight: 10
  },
  reportSummaryHeader: {
    marginBottom: 14
  },
  reportHeaderVal: {
    color: '#a855f7',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 4
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#581c87'
  },
  detailLabel: {
    color: '#e9d5ff',
    fontSize: 14
  },
  detailVal: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14
  },
  logoutFullBtn: {
    flexDirection: 'row',
    backgroundColor: '#b91c1c',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20
  },
  logoutFullBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15
  },
  demoCredentialsText: {
    color: '#e9d5ff',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 16
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: '#3b0764',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#7e22ce'
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  navItemActive: {},
  navText: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 2
  },
  navTextActive: {
    color: '#a855f7',
    fontWeight: 'bold'
  },
  colDelBtn: {
    backgroundColor: '#b91c1c',
    padding: 6,
    borderRadius: 6
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16
  },
  fab: {
    backgroundColor: '#a855f7',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  listMakeEntryBtn: {
    backgroundColor: '#10b981',
    borderRadius: 6,
    padding: 8,
    marginRight: 8
  },
  listEditBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 6,
    padding: 8,
    marginRight: 8
  },
  listDelBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 6,
    padding: 8
  },
  dayReportTabBtn: {
    backgroundColor: '#3b0764',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
    flex: 1,
    marginHorizontal: 2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#7e22ce'
  },
  dayReportTabBtnActive: {
    backgroundColor: '#a855f7',
    borderColor: '#a855f7'
  },
  dayReportTabText: {
    color: '#d8b4fe',
    fontSize: 10,
    fontWeight: 'bold',
    textAlign: 'center'
  },
  dayReportTabTextActive: {
    color: '#ffffff'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalContent: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: '#334155'
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 12
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#f8fafc'
  },
  modalSub: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2
  },
  modalCloseBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#334155'
  },
  historyStatsCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155'
  },
  historyStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4
  },
  historyStatLabel: {
    fontSize: 13,
    color: '#94a3b8'
  },
  historyStatVal: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#f8fafc'
  },
  historyLogItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  historyLogDate: {
    fontSize: 13,
    fontWeight: '600',
    color: '#f8fafc'
  },
  historyLogBy: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  historyLogAmt: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#10b981'
  },
  actionPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6
  },
  actionPdfBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 4
  }
});
