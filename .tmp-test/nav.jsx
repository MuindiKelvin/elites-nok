import React from 'react';
import ReactDOM from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import '../src/styles.css';
import { HashRouter, Route, Routes } from 'react-router-dom';
import AppLayout from '../src/components/AppLayout';
ReactDOM.createRoot(document.getElementById('root')).render(<HashRouter><Routes><Route element={<AppLayout />}><Route index element={<h2>x</h2>} /></Route></Routes></HashRouter>);
