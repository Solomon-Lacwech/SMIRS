(() => {
    'use strict';

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
    const roleLabels = {
        administrator: 'Administrator',
        head_teacher: 'Head Teacher',
        deputy_head_teacher: 'Deputy Head Teacher',
        director_of_studies: 'Director of Studies',
        bursar: 'Bursar',
        board_member: 'Board Member'
    };
    const domainLabels = {
        enrolment: 'Enrolment',
        attendance: 'Attendance',
        academic: 'Academic',
        finance: 'Finance',
        staffing: 'Staffing',
        discipline: 'Discipline',
        inventory: 'Inventory',
        combined: 'Whole-school'
    };
    const domainIcons = { enrolment: '♧', attendance: '◷', academic: '▥', finance: '$', staffing: '♙', discipline: '◇', inventory: '▤', combined: '⌘' };
    const fields = {
        enrolment: [['male_count', 'Male learners'], ['female_count', 'Female learners'], ['new_admissions', 'New admissions'], ['transfers_out', 'Transfers out']],
        attendance: [['school_days', 'School days'], ['attendance_rate', 'Attendance rate (%)'], ['chronic_absentees', 'Chronic absentees']],
        academic: [['class_mean', 'Class mean'], ['pass_rate', 'Pass rate (%)'], ['best_subject', 'Best-performing subject'], ['weakest_subject', 'Subject needing support']],
        finance: [['total_billed', 'Total billed'], ['total_collected', 'Total collected'], ['total_expenditure', 'Total expenditure'], ['payroll_cost', 'Payroll cost'], ['budget_amount', 'Budget amount']],
        staffing: [['teaching_staff', 'Teaching staff'], ['support_staff', 'Support staff'], ['weekly_teaching_hours', 'Weekly teaching hours'], ['learner_teacher_ratio', 'Learner-to-teacher ratio']],
        discipline: [['incident_count', 'Behaviour incidents'], ['suspensions', 'Suspensions'], ['counselling_sessions', 'Counselling sessions']]
    };
    const trendSeries = {
        learners: { label: 'Learners', color: 'var(--chart-series-1)' },
        attendance_rate: { label: 'Attendance', color: 'var(--chart-series-2)' },
        pass_rate: { label: 'Pass rate', color: 'var(--chart-series-3)' }
    };
    const roleTrendSeries = {
        administrator: ['learners', 'attendance_rate', 'pass_rate'],
        head_teacher: ['learners', 'attendance_rate', 'pass_rate'],
        deputy_head_teacher: ['learners', 'attendance_rate'],
        director_of_studies: ['learners', 'attendance_rate', 'pass_rate'],
        bursar: ['learners'],
        board_member: ['learners', 'attendance_rate', 'pass_rate']
    };
    const alertWriterDomains = {
        head_teacher: ['enrolment', 'staffing'],
        deputy_head_teacher: ['attendance', 'discipline'],
        director_of_studies: ['academic'],
        bursar: ['finance']
    };
    const roleValueDomains = {
        administrator: Object.keys(domainLabels),
        head_teacher: Object.keys(domainLabels),
        deputy_head_teacher: ['enrolment', 'attendance', 'academic', 'staffing', 'discipline', 'inventory'],
        director_of_studies: ['enrolment', 'attendance', 'academic', 'discipline', 'inventory'],
        bursar: ['enrolment', 'finance', 'staffing', 'inventory'],
        board_member: Object.keys(domainLabels)
    };

    let csrf = '';
    let currentUser = null;
    let currentPage = 'dashboard';
    let dashboardData = null;
    let dashboardChart = null;
    let cache = {};
    let toastTimer = 0;
    let setupCredentials = null;
    let pendingRegistrationCount = null;
    let pendingRegistrationTimer = null;
    let pendingRegistrationPollErrorShown = false;

    const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const titleCase = value => String(value ?? '').replaceAll('_', ' ').replace(/\b[a-z]/g, char => char.toUpperCase());
    const termName = term => term ? `${term.term_name} ${term.academic_year}` : 'No reporting term';
    const empty = message => `<div class="empty-state">${esc(message)}</div>`;

    async function api(action, data = null, query = '') {
        const options = { credentials: 'same-origin', headers: { Accept: 'application/json' } };
        if (data !== null) {
            options.method = 'POST';
            options.headers['Content-Type'] = 'application/json';
            options.headers['X-CSRF-Token'] = csrf;
            options.body = JSON.stringify(data);
        }
        const response = await fetch(`api.php?action=${encodeURIComponent(action)}${query}`, options);
        if (response.status === 401 && action !== 'login' && action !== 'session') {
            currentUser = null;
            showLogin();
            throw new Error('Your session has expired. Please sign in again.');
        }
        if (!response.ok) {
            let message = 'The request could not be completed.';
            try { message = (await response.json()).error || message; } catch { /* Keep the standard error message for invalid responses. */ }
            throw new Error(message);
        }
        return response.json();
    }

    function toast(message, error = false) {
        const element = $('#toast');
        element.textContent = message;
        element.classList.toggle('error', error);
        element.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => element.classList.remove('show'), 3300);
    }

    function showLogin(message = '') {
        if (pendingRegistrationTimer !== null) {
            clearInterval(pendingRegistrationTimer);
            pendingRegistrationTimer = null;
        }
        $('#app').hidden = true;
        $('#login-view').hidden = false;
        $('#login-error').hidden = !message;
        $('#login-error').textContent = message;
        $('#login-form').reset();
    }

    function showApp(user, credentials = null) {
        currentUser = user;
        setupCredentials = credentials;
        dashboardData = null;
        pendingRegistrationCount = null;
        $('#login-view').hidden = true;
        $('#app').hidden = false;
        $('#user-name').textContent = user.full_name;
        $('#user-role').textContent = roleLabels[user.role] || titleCase(user.role);
        $('#user-avatar').textContent = (user.full_name.trim()[0] || 'U').toUpperCase();
        $('#footer-year').textContent = new Date().getFullYear();
        buildNavigation();
        startPendingRegistrationPolling();
        const requestedPage = new URLSearchParams(window.location.search).get('page') || 'dashboard';
        const page = navItems(user.role).some(item => item[0] === requestedPage) ? requestedPage : 'dashboard';
        if (page !== requestedPage) {
            window.history.replaceState(null, '', 'index.php');
        }
        renderPage(page).then(() => {
            if (currentUser.must_change_password) {
                openPasswordChange(true);
            } else if (setupCredentials?.length) {
                openBootstrapCredentials();
            }
        });
    }

    function navItems(role) {
        const all = [
            ['dashboard', 'Overview', '◫'],
            ['enrolment', 'Enrolment', domainIcons.enrolment],
            ['attendance', 'Attendance', domainIcons.attendance],
            ['academic', 'Academic', domainIcons.academic],
            ['finance', 'Finance', domainIcons.finance],
            ['staffing', 'Staffing', domainIcons.staffing],
            ['discipline', 'Discipline', domainIcons.discipline],
            ['inventory', 'Inventory', domainIcons.inventory],
            ['indicators', 'Indicators', '⌁'],
            ['values', 'Indicator values', '▦'],
            ['reports', 'Reports', '▤'],
            ['alerts', 'Alerts', '◉'],
            ['returns', 'Statutory returns', '⇧'],
            ['users', 'User management', '♙'],
            ['sources', 'Data sources', '↻'],
            ['terms', 'Terms & classes', '▣'],
            ['audit', 'Audit log', '≡']
        ];
        const permissions = {
            administrator: ['dashboard', 'enrolment', 'attendance', 'academic', 'finance', 'staffing', 'discipline', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'users', 'sources', 'terms', 'audit'],
            head_teacher: ['dashboard', 'enrolment', 'attendance', 'academic', 'finance', 'staffing', 'discipline', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'terms'],
            deputy_head_teacher: ['dashboard', 'enrolment', 'attendance', 'academic', 'staffing', 'discipline', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'terms'],
            director_of_studies: ['dashboard', 'enrolment', 'attendance', 'academic', 'discipline', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'terms'],
            bursar: ['dashboard', 'enrolment', 'finance', 'staffing', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'terms'],
            board_member: ['dashboard', 'enrolment', 'attendance', 'academic', 'finance', 'staffing', 'discipline', 'inventory', 'indicators', 'values', 'reports', 'alerts', 'returns', 'terms', 'audit']
        };
        return all.filter(item => (permissions[role] || []).includes(item[0]));
    }

    function buildNavigation() {
        $('#navigation').innerHTML = navItems(currentUser.role).map(([key, label, icon]) =>
            `<a class="nav-item${key === currentPage ? ' active' : ''}" href="index.php?page=${encodeURIComponent(key)}"${key === currentPage ? ' aria-current="page"' : ''}><span class="nav-icon">${esc(icon)}</span><span class="nav-label">${esc(label)}</span>${key === 'alerts' && dashboardData?.unread_alerts ? `<span class="nav-count">${dashboardData.unread_alerts}</span>` : ''}${key === 'users' && currentUser.role === 'administrator' && pendingRegistrationCount ? `<span class="nav-count nav-count-pending">${pendingRegistrationCount}</span>` : ''}</a>`
        ).join('');
    }

    function pendingRegistrationNotice(count) {
        if (!count) return '';
        const registrations = `${count} pending staff registration${count === 1 ? '' : 's'}`;
        return `<div class="pending-notice" role="status"><span><strong>${esc(registrations)}</strong> need administrator approval before those staff can sign in.</span><a class="button button-primary button-small" href="index.php?page=users">Review registrations</a></div>`;
    }

    function pendingRegistrationAlert(count) {
        if (!count) return '';
        const registrations = `${count} staff registration${count === 1 ? '' : 's'} waiting for approval`;
        return `<div class="alert-list"><div class="alert-item"><span class="severity-mark"></span><div class="alert-copy"><strong>${esc(registrations)}</strong><small>New staff cannot sign in until an administrator approves their accounts.</small></div><span class="badge pending">Pending</span><a class="table-action" href="index.php?page=users">Review</a></div></div>`;
    }

    function updatePendingRegistrationCount(count, notify = false) {
        const previousCount = pendingRegistrationCount;
        pendingRegistrationCount = count;
        if (currentUser?.role === 'administrator') {
            buildNavigation();
            const notice = $('#pending-registration-notice');
            if (notice) notice.innerHTML = pendingRegistrationNotice(count);
            const alert = $('#pending-staff-alert');
            if (alert) alert.innerHTML = pendingRegistrationAlert(count);
            if (notify && previousCount !== null && count > previousCount) {
                toast('New staff registration received. Review it in User management.');
            }
        }
    }

    async function checkPendingRegistrations(notify = false) {
        const result = await api('pending_registrations');
        pendingRegistrationPollErrorShown = false;
        updatePendingRegistrationCount(Number(result.count), notify);
    }

    function startPendingRegistrationPolling() {
        if (pendingRegistrationTimer !== null) clearInterval(pendingRegistrationTimer);
        pendingRegistrationTimer = null;
        if (currentUser.role !== 'administrator' || currentUser.must_change_password) return;
        checkPendingRegistrations().catch(error => {
            if (!pendingRegistrationPollErrorShown && currentUser?.role === 'administrator') {
                toast(error.message, true);
                pendingRegistrationPollErrorShown = true;
            }
        });
        pendingRegistrationTimer = setInterval(() => {
            checkPendingRegistrations(true).catch(error => {
                if (!pendingRegistrationPollErrorShown && currentUser?.role === 'administrator') {
                    toast(error.message, true);
                    pendingRegistrationPollErrorShown = true;
                }
            });
        }, 30000);
    }

    function setHeading(label) {
        $('#breadcrumb-current').textContent = label;
        document.title = `${label} — SMIRS School Reporting`;
    }

    function navigate(page) {
        if (!navItems(currentUser.role).some(item => item[0] === page)) return;
        window.location.assign(`index.php?page=${encodeURIComponent(page)}`);
    }

    async function renderPage(page) {
        if (!navItems(currentUser.role).some(item => item[0] === page)) return;
        if (dashboardChart) {
            dashboardChart.destroy();
            dashboardChart = null;
        }
        currentPage = page;
        cache = {};
        buildNavigation();
        const label = navItems(currentUser.role).find(item => item[0] === page)?.[1] || 'Overview';
        setHeading(label);
        $('#main-content').innerHTML = '<div class="loading-state">Loading school information…</div>';
        try {
            if (page === 'dashboard') return await renderDashboard();
            if (fields[page]) return await renderDomain(page);
            if (page === 'inventory') return await renderInventory();
            if (page === 'indicators') return await renderIndicators();
            if (page === 'values') return await renderValues();
            if (page === 'users') return await renderUsers();
            if (page === 'terms') return await renderTerms();
            if (page === 'alerts') return await renderAlerts();
            if (page === 'returns') return await renderReturns();
            if (page === 'sources') return await renderSources();
            if (page === 'reports') return await renderReports();
            if (page === 'audit') return await renderAudit();
        } catch (error) {
            $('#main-content').innerHTML = `<div class="flash-error">${esc(error.message)}</div>`;
        }
    }

    function heading(eyebrow, title, description, actions = '') {
        return `<div class="page-heading"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="heading-actions">${actions}</div></div>`;
    }

    function panel(title, content, subtitle = '', action = '') {
        return `<section class="panel"><div class="panel-header"><div><div class="panel-title">${esc(title)}</div>${subtitle ? `<div class="panel-subtitle">${esc(subtitle)}</div>` : ''}</div>${action}</div>${content}</section>`;
    }

    function formatNum(value, decimals = 0) {
        if (value === null || value === undefined || value === '') return '—';
        const number = Number(value);
        return Number.isFinite(number) ? number.toLocaleString(undefined, { maximumFractionDigits: decimals }) : String(value);
    }

    async function renderDashboard() {
        const data = await api('dashboard');
        dashboardData = data;
        const pendingRegistrations = currentUser.role === 'administrator'
            ? pendingRegistrationCount ?? Number(data.pending_registrations)
            : 0;
        if (currentUser.role === 'administrator') {
            updatePendingRegistrationCount(pendingRegistrations);
        }
        buildNavigation();
        $('#term-label').textContent = termName(data.term);
        $('#notification-dot').hidden = !data.unread_alerts;
        const cardIcons = ['♙', '◷', '▥', '$', '◈', '⌘'];
        const cards = data.cards.map((card, index) =>
            `<article class="stat-card"><div class="stat-top"><span>${esc(card.label)}</span><span class="stat-icon ${esc(card.tone || ['blue', 'green', 'orange', 'pink'][index % 4])}">${esc(cardIcons[index % cardIcons.length])}</span></div><div class="stat-value">${esc(card.value)}</div><div class="stat-note">${esc(card.change)}</div></article>`
        ).join('');
        const staffApprovalAlert = currentUser.role === 'administrator'
            ? `<div id="pending-staff-alert">${pendingRegistrationAlert(pendingRegistrations)}</div>`
            : '';
        const systemAlertContent = data.alerts.length ? `<div class="alert-list">${data.alerts.map(alert =>
            `<div class="alert-item"><span class="severity-mark ${esc(alert.severity)}"></span><div class="alert-copy"><strong>${esc(alert.message)}</strong><small>${esc(alert.indicator_name)} · ${esc(alert.term_name)} ${esc(alert.academic_year)}</small></div><span class="badge ${esc(alert.severity)}">${esc(titleCase(alert.severity))}</span></div>`
        ).join('')}</div>` : empty(pendingRegistrations ? 'No unacknowledged school performance alerts.' : 'No unacknowledged alerts. Your team is all caught up.');
        const alertContent = staffApprovalAlert + systemAlertContent;
        const alertAction = `<a class="panel-link" href="index.php?page=alerts">View all →</a>`;
        const seriesKeys = roleTrendSeries[currentUser.role] || [];
        const hasTrendData = renderTrend(data.trend, seriesKeys);
        const latest = data.trend.map(row => `<tr><td>${esc(row.term_name)} ${esc(row.academic_year)}</td>${seriesKeys.map(key => {
            const value = row[key];
            const formatted = value === null || value === undefined ? '—' : `${formatNum(value, key === 'learners' ? 0 : 1)}${key === 'learners' ? '' : '%'}`;
            return `<td>${formatted}</td>`;
        }).join('')}</tr>`).join('');
        const headCells = seriesKeys.map(key => `<th>${esc(trendSeries[key].label)}</th>`).join('');
        const trendTable = data.trend.length ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Reporting period</th>${headCells}</tr></thead><tbody>${latest}</tbody></table></div>` : empty('Add summary figures to see reporting periods.');
        $('#main-content').innerHTML = `
            ${heading('SCHOOL AT A GLANCE', data.title, data.term ? `Your school performance for ${termName(data.term)}.` : 'Create a reporting term and enter your first school summaries.', `<a class="button button-secondary" href="index.php?page=reports">▤ &nbsp;Generate report</a>`)}
            ${currentUser.role === 'administrator' ? `<div id="pending-registration-notice">${pendingRegistrationNotice(pendingRegistrationCount ?? Number(data.pending_registrations))}</div>` : ''}
            <div class="stat-grid">${cards || '<article class="panel empty-state">No dashboard indicators are available for your role yet.</article>'}</div>
            <div class="dashboard-grid">
                ${panel('School performance', `<div class="chart-area">${hasTrendData ? '<canvas id="school-performance-chart" role="img" aria-label="School performance trends"><p>School performance trends across recent terms.</p></canvas>' : '<div class="empty-state">Performance trends will appear as your school enters summary data.</div>'}</div>${hasTrendData ? `<div class="chart-legend">${seriesKeys.map(key => `<span><i class="legend-dot" style="background:${trendSeries[key].color}"></i>${esc(trendSeries[key].label)}</span>`).join('')}</div>` : ''}`, 'A quick look across recent reporting periods')}
                ${panel('Needs your attention', alertContent, `${data.unread_alerts} active alerts · ${data.pending_returns} returns in progress`, alertAction)}
            </div>
            ${panel('Recent reporting periods', trendTable, 'Figures captured for each period', '<a class="panel-link" href="index.php?page=reports">All reports →</a>')}
        `;
        if (hasTrendData) {
            const colors = getComputedStyle(document.documentElement);
            const datasets = seriesKeys.map(key => ({
                label: trendSeries[key].label,
                data: [...data.trend].reverse().map(row => row[key] === null || row[key] === undefined ? null : Number(row[key])),
                borderColor: colors.getPropertyValue(trendSeries[key].color.slice(4, -1)).trim(),
                backgroundColor: colors.getPropertyValue(trendSeries[key].color.slice(4, -1)).trim(),
                pointBackgroundColor: colors.getPropertyValue(trendSeries[key].color.slice(4, -1)).trim(),
                borderWidth: 2.5,
                pointRadius: 3,
                pointHoverRadius: 5,
                tension: 0.3,
                spanGaps: false,
                yAxisID: key === 'learners' ? 'yLearners' : 'yPercent'
            }));
            const hasLearners = seriesKeys.includes('learners');
            const hasPercentages = seriesKeys.some(key => key !== 'learners');
            dashboardChart = new Chart($('#school-performance-chart'), {
                type: 'line',
                data: {
                    labels: [...data.trend].reverse().map(term => `${term.term_name} ${term.academic_year}`),
                    datasets
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { intersect: false, mode: 'index' },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: context => {
                                    const isLearners = context.dataset.yAxisID === 'yLearners';
                                    return `${context.dataset.label}: ${formatNum(context.parsed.y, isLearners ? 0 : 1)}${isLearners ? '' : '%'}`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { display: false },
                            ticks: { color: '#64748b', maxRotation: 0, autoSkip: true }
                        },
                        yLearners: {
                            display: hasLearners,
                            beginAtZero: true,
                            position: 'left',
                            grid: { color: '#e8ecf1', borderDash: [3, 4], drawOnChartArea: true },
                            ticks: { color: '#64748b', precision: 0 }
                        },
                        yPercent: {
                            display: hasPercentages,
                            min: 0,
                            max: 100,
                            position: 'right',
                            grid: { color: '#e8ecf1', borderDash: [3, 4], drawOnChartArea: !hasLearners },
                            ticks: { color: '#64748b', callback: value => `${value}%` }
                        }
                    }
                }
            });
        }
    }

    function renderTrend(rows, seriesKeys) {
        const data = [...rows].reverse();
        if (!data.some(row => seriesKeys.some(key => row[key] !== null && row[key] !== undefined))) {
            return false;
        }
        return true;
    }

    function table(headers, rows) {
        if (!rows.length) return empty('No records yet. Add your first entry to get started.');
        return `<div class="data-table-wrap"><table class="data-table"><thead><tr>${headers.map(header => `<th>${esc(header.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map(header => `<td>${header.render ? header.render(row) : esc(row[header.key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }

    function badge(value) {
        return `<span class="badge ${esc(String(value ?? '').toLowerCase())}">${esc(titleCase(value || 'Pending'))}</span>`;
    }

    async function renderDomain(domain) {
        const data = await api('records', null, `&domain=${encodeURIComponent(domain)}`);
        cache.domainData = data;
        const titles = {
            enrolment: ['LEARNER POPULATION', 'Enrolment', 'Track admissions, learner numbers, and transfers across classes.'],
            attendance: ['SCHOOL OPERATIONS', 'Attendance', 'Keep an eye on attendance patterns and learners who need support.'],
            academic: ['LEARNING OUTCOMES', 'Academic performance', 'Follow class results, pass rates, and subject strengths.'],
            finance: ['SCHOOL FINANCE', 'Financial position', 'Monitor fee collection, expenditure, budgets, and school finances.'],
            staffing: ['PEOPLE & CAPACITY', 'Staffing', 'Report on the teaching team, weekly workload, and learner–teacher ratio.'],
            discipline: ['LEARNER WELLBEING', 'Discipline & wellbeing', 'Monitor incidents, suspensions, and counselling support.']
        }[domain];
        let createButton = '';
        if (canWriteSummary(domain)) createButton = `<button class="button button-primary" type="button" data-action="summary">＋ &nbsp;Add summary</button>`;
        const columns = [
            { label: 'Reporting period', render: row => `${esc(row.term_name)} ${esc(row.academic_year)}` },
            ...(rowHasClass(domain) ? [{ label: 'Class', key: 'class_name' }] : []),
            ...fields[domain].map(([key, label]) => ({ label, render: row => esc(row[key] ?? '—') })),
            { label: 'Notes', key: 'notes' },
            { label: 'Entered by', render: row => `<span class="table-muted">${esc(row.entered_by_name || '—')}</span>` }
        ];
        $('#main-content').innerHTML = heading('SUMMARY DATA', titles[1], `${titles[2]} Summary records are entered by administrators until operational-system sync is configured.`, createButton) +
            panel(`${titles[1]} summaries`, table(columns, data.records), `${data.records.length} most recent entries`);
    }

    function rowHasClass(domain) { return ['enrolment', 'attendance', 'academic', 'discipline'].includes(domain); }
    function canWriteSummary(domain) {
        return Boolean(fields[domain]) && currentUser.role === 'administrator';
    }

    async function renderInventory() {
        const data = await api('inventory');
        cache.inventory = data;
        const action = data.can_write ? '<button class="button button-primary" type="button" data-action="inventory-value">＋ &nbsp;Record inventory value</button>' : '';
        $('#main-content').innerHTML = heading('SCHOOL RESOURCES', 'Inventory indicators', 'Follow your school’s stock and resources using termly summary indicators.', action) +
            panel('Inventory indicator values', table([
                { label: 'Indicator', key: 'indicator_name' }, { label: 'Reporting period', render: row => `${esc(row.term_name)} ${esc(row.academic_year)}` },
                { label: 'Class', render: row => esc(row.class_name || 'School-wide') }, { label: 'Value', render: row => `${esc(row.value)} ${esc(row.unit)}` },
                { label: 'Variance from target', render: row => row.variance === null ? '—' : `${Number(row.variance) > 0 ? '+' : ''}${esc(row.variance)}` },
                { label: 'Entered by', render: row => `<span class="table-muted">${esc(row.entered_by_name || '—')}</span>` }
            ], data.values), `${data.values.length} most recent entries · ${data.indicators.length} inventory indicators`);
    }

    async function renderIndicators() {
        const data = await api('indicators');
        cache.indicators = data.indicators;
        const create = currentUser.role === 'administrator' ? '<button class="button button-primary" type="button" data-action="indicator">＋ &nbsp;Add indicator</button>' : '';
        const headers = [
            { label: 'Indicator', key: 'indicator_name' }, { label: 'Domain', render: row => esc(domainLabels[row.domain] || row.domain) },
            { label: 'Unit', key: 'unit' }, { label: 'Target', render: row => esc(row.target_value ?? '—') },
            { label: 'Alert rule', render: row => row.alert_condition ? `${esc(titleCase(row.alert_condition))} ${esc(row.alert_threshold)} · ${badge(row.alert_severity)}` : '<span class="table-muted">Not configured</span>' },
            { label: 'Values entered', key: 'value_count' }, { label: 'Status', render: row => badge(row.is_active ? 'healthy' : 'delayed') }
        ];
        $('#main-content').innerHTML = heading('REFERENCE DATA', 'Performance indicators', 'Review school performance measures, targets, and threshold alerts.', create) +
            panel('Configured indicators', table(headers, data.indicators), `${data.indicators.length} indicators`);
    }

    async function renderValues() {
        const domains = Object.entries(domainLabels).filter(([domain]) => roleValueDomains[currentUser.role]?.includes(domain));
        const domain = $('#main-content [name="domain"]')?.value || domains[0]?.[0] || '';
        if (!domain) throw new Error('There are no indicator domains available for your role.');
        const [data, reference] = await Promise.all([
            api('values', null, `&domain=${encodeURIComponent(domain)}`),
            cache.terms ? Promise.resolve({ terms: cache.terms, classes: cache.classes || [] }) : loadReference()
        ]);
        cache.values = data.values;
        const options = domains.map(item => `<option value="${esc(item[0])}" ${item[0] === domain ? 'selected' : ''}>${esc(domainLabels[item[0]])}</option>`).join('');
        const headers = [
            { label: 'Indicator', key: 'indicator_name' }, { label: 'Reporting period', render: row => `${esc(row.term_name)} ${esc(row.academic_year)}` },
            { label: 'Class', key: 'class_name' }, { label: 'Value', render: row => `${esc(row.value)} ${esc(row.unit)}` },
            { label: 'Variance from target', render: row => row.variance === null ? '—' : `${Number(row.variance) > 0 ? '+' : ''}${esc(row.variance)}` },
            { label: 'Entered by', render: row => `<span class="table-muted">${esc(row.entered_by_name || '—')}</span>` }
        ];
        $('#main-content').innerHTML = heading('PERFORMANCE TRACKING', 'Indicator values', 'Review recorded values. Manual entry is disabled; automatic calculation is not yet available.') +
            `<div style="margin-bottom:13px"><select class="filter-select" name="domain" aria-label="Select domain">${options}</select></div>` +
            panel('Captured values', table(headers, data.values), `${data.values.length} most recent entries`);
        cache.terms = reference.terms;
        cache.classes = reference.classes;
    }

    async function loadReference() {
        const terms = await api('terms');
        const classes = (await api('classes')).classes;
        cache.terms = terms.terms;
        cache.classes = classes;
        return { terms: terms.terms, classes };
    }

    async function renderUsers() {
        const data = await api('users');
        cache.users = data.users;
        const headers = [
            { label: 'Account', render: row => `<strong>${esc(row.full_name)}</strong><br><span class="table-muted">${esc(row.username)}</span>` },
            { label: 'Role', render: row => esc(roleLabels[row.role]) }, { label: 'Linked ID', key: 'linked_id' },
            { label: 'Last sign in', render: row => `<span class="table-muted">${esc(row.last_login_at || 'Never')}</span>` },
            { label: 'Status', render: row => Number(row.is_active) ? badge('healthy') : badge(Number(row.is_pending_registration) ? 'pending' : 'delayed') },
            { label: 'Actions', render: row => `<button class="table-action" type="button" data-action="edit-user" data-id="${Number(row.id)}">Edit</button> <button class="table-action" type="button" data-action="reset-user-password" data-id="${Number(row.id)}">Reset password</button> ${Number(row.id) === Number(currentUser.id) ? '<span class="table-muted">You</span>' : `<button class="table-action ${Number(row.is_active) ? 'danger' : ''}" type="button" data-action="toggle-user" data-id="${Number(row.id)}">${Number(row.is_active) ? 'Deactivate' : 'Approve & activate'}</button>`}` }
        ];
        const pendingCount = data.users.filter(user => Number(user.is_pending_registration)).length;
        updatePendingRegistrationCount(pendingCount);
        $('#main-content').innerHTML = heading('ACCESS & SECURITY', 'User management', 'Create accounts or review role-selected registrations. New accounts stay pending until approved.', '<button class="button button-primary" type="button" data-action="user">＋ &nbsp;Add user</button>') +
            panel('School accounts', table(headers, data.users), `${pendingCount} awaiting approval · ${data.users.length} total accounts`);
    }

    async function renderTerms() {
        const [termsData, classesData] = await Promise.all([api('terms'), api('classes')]);
        cache.terms = termsData.terms;
        cache.classes = classesData.classes;
        const termRows = termsData.terms.map(term => ({ ...term, _actions: `<span class="badge ${Number(term.is_current) ? 'healthy' : ''}">${Number(term.is_current) ? 'Current period' : 'Past period'}</span>` }));
        const termTable = table([
            { label: 'Academic year', key: 'academic_year' }, { label: 'Reporting period', key: 'term_name' },
            { label: 'Start date', key: 'start_date' }, { label: 'End date', key: 'end_date' },
            { label: 'Status', render: row => row._actions }
        ], termRows);
        const classTable = table([
            { label: 'Class', key: 'class_name' }, { label: 'School level', render: row => esc(titleCase(row.school_level)) },
            { label: 'Stream', key: 'stream' }, { label: 'Status', render: row => badge(row.is_active ? 'healthy' : 'delayed') }
        ], classesData.classes);
        const canEdit = currentUser.role === 'administrator';
        $('#main-content').innerHTML = heading('SCHOOL SETUP', 'Terms & classes', canEdit ? 'Manage the school calendar and class reference data.' : 'Review the school calendar and class reference data.', canEdit ? '<button class="button button-secondary" type="button" data-action="class">＋ Add class</button><button class="button button-primary" type="button" data-action="term">＋ Add term</button>' : '') +
            `<div class="dashboard-grid">${panel('Reporting periods', termTable, `${termsData.terms.length} terms`)}${panel('School classes', classTable, `${classesData.classes.length} active classes`)}</div>`;
    }

    async function renderAlerts() {
        const data = await api('alerts');
        const rows = data.alerts.map(alert => ({
            ...alert,
            _period: `${alert.term_name} ${alert.academic_year}`,
            _status: `${badge(alert.severity)} &nbsp; ${badge(Number(alert.is_acknowledged) ? 'acknowledged' : 'pending')}`,
            _action: data.can_acknowledge && alertWriterDomains[currentUser.role]?.includes(alert.domain) && !Number(alert.is_acknowledged)
                ? `<button class="table-action" type="button" data-action="ack-alert" data-id="${Number(alert.id)}">Acknowledge</button>`
                : `<span class="table-muted">${esc(alert.acknowledged_name || '—')}</span>`
        }));
        $('#main-content').innerHTML = heading('EARLY WARNING', 'Alerts', 'Threshold alerts help your team spot trends before they become challenges.', '') +
            panel('School alerts', table([
                { label: 'Indicator', key: 'indicator_name' }, { label: 'Message', key: 'message' }, { label: 'Period', key: '_period' },
                { label: 'Severity · Status', render: row => row._status }, { label: 'Action', render: row => row._action }
            ], rows), `${rows.filter(row => !Number(row.is_acknowledged)).length} active alerts · Acknowledgement is recorded in the audit log`);
    }

    async function renderReturns() {
        const data = await api('returns');
        cache.returnTerms = data.terms;
        const statusAction = (row) => {
            const allowed = {
                pending: ['prepared'],
                prepared: ['submitted'],
                late: ['submitted'],
                submitted: ['acknowledged']
            }[row.status] || [];
            return data.can_manage && allowed.length ? `<button class="table-action" type="button" data-action="return-status" data-id="${Number(row.id)}" data-status="${allowed[0]}">Mark ${esc(allowed[0])}</button>` : '<span class="table-muted">—</span>';
        };
        const rows = data.returns.map(row => ({ ...row, _period: `${row.term_name} ${row.academic_year}` }));
        $('#main-content').innerHTML = heading('EDUCATION AUTHORITY', 'Statutory returns', 'Track required school submissions from preparation through acknowledgement.', data.can_manage ? '<button class="button button-primary" type="button" data-action="return">＋ &nbsp;Add return</button>' : '') +
            panel('Return register', table([
                { label: 'Return', key: 'return_name' }, { label: 'Authority', key: 'authority' }, { label: 'Reporting period', key: '_period' },
                { label: 'Due date', key: 'due_date' }, { label: 'Submitted', key: 'submission_date' }, { label: 'Status', render: row => badge(row.status) },
                { label: 'Action', render: row => statusAction(row) }
            ], rows), `${rows.length} returns · Late returns update automatically after their due date`);
    }

    async function renderSources() {
        const data = await api('sources');
        cache.sources = data.sources;
        const rows = data.sources.map(source => ({
            ...source,
            _action: `<button class="table-action" type="button" data-action="sync-source" data-id="${Number(source.id)}">Record status</button>`
        }));
        $('#main-content').innerHTML = heading('CONNECTED SYSTEMS', 'Data sources', 'Record the latest result reported by each operational system.', '<span class="badge information">Status recording only · No external import configured</span>') +
            panel('Source health', table([
                { label: 'Operational system', key: 'source_name' }, { label: 'Domain', render: row => esc(domainLabels[row.domain]) },
                { label: 'Frequency', render: row => esc(titleCase(row.sync_frequency)) }, { label: 'Last sync', key: 'last_sync_at' },
                { label: 'Connection status', render: row => badge(row.sync_status) }, { label: 'Action', render: row => row._action }
            ], rows), 'Manual status updates do not transfer data from external systems');
    }

    async function renderReports() {
        const [data, termData] = await Promise.all([api('reports'), cache.terms ? Promise.resolve({ terms: cache.terms }) : api('terms')]);
        cache.reportDefinitions = data.definitions;
        cache.terms = termData.terms;
        const form = `<form id="report-form" class="modal-form" data-form="report"><div class="form-grid">
            <label class="form-full">Report<select name="definition_id" required>${data.definitions.map(report => `<option value="${Number(report.id)}">${esc(report.report_name)} · ${esc(domainLabels[report.domain])}</option>`).join('')}</select></label>
            <label>Reporting period<select name="term_id" required>${termData.terms.map(term => `<option value="${Number(term.id)}">${esc(termName(term))}</option>`).join('')}</select></label>
            <label>Format<select name="format"><option value="screen">View on screen</option><option value="csv">Download CSV / Excel</option></select></label>
            </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Generate report</button></div></form>`;
        const rows = data.generated.map(report => ({ ...report, _term: report.term_name ? `${report.term_name} ${report.academic_year}` : '—' }));
        $('#main-content').innerHTML = heading('REPORTING & INSIGHTS', 'School reports', 'Generate term reports on screen or download a spreadsheet-ready CSV file.', '<button class="button button-primary" type="button" data-action="generate-report">▤ &nbsp;New report</button>') +
            panel('Available reports', table([
                { label: 'Report', key: 'report_name' }, { label: 'Domain', render: row => esc(domainLabels[row.domain] || row.domain) },
                { label: 'Description', render: row => `<span class="table-muted">${esc(row.description || 'Summary report')}</span>` },
                { label: 'Format', render: row => '<span class="badge information">On screen · CSV</span>' }
            ], data.definitions), `${data.definitions.length} reports available to your role`) +
            `<div style="height:14px"></div>` +
            panel('Recently generated', table([
                { label: 'Report', key: 'report_name' }, { label: 'Period', key: '_term' }, { label: 'Format', render: row => badge(row.format) },
                { label: 'Generated by', render: row => `<span class="table-muted">${esc(row.generated_by_name || '—')}</span>` },
                { label: 'Date', key: 'generated_at' }
            ], rows), `${rows.length} recently generated`);
        cache.reportForm = form;
    }

    async function renderAudit() {
        const data = await api('audit');
        const rows = data.entries.map(entry => ({ ...entry, _user: entry.full_name ? `${entry.full_name} (${entry.username})` : 'System' }));
        $('#main-content').innerHTML = heading('ACCOUNTABILITY', 'Audit log', 'A read-only history of sign-ins and changes to school records.', '') +
            panel('Recent activity', table([
                { label: 'Date & time', key: 'created_at' }, { label: 'User', key: '_user' },
                { label: 'Action', render: row => badge(row.action) }, { label: 'Table', key: 'table_name' },
                { label: 'Record ID', key: 'record_id' }, { label: 'IP address', key: 'ip_address' }
            ], rows), `Last ${rows.length} audit events`);
    }

    function options(items, selected = '') {
        return items.map(item => `<option value="${esc(item.value)}" ${String(item.value) === String(selected) ? 'selected' : ''}>${esc(item.label)}</option>`).join('');
    }

    function formField(name, label, type = 'text', required = true, attrs = '') {
        return `<label>${esc(label)}<input name="${esc(name)}" type="${esc(type)}" ${required ? 'required' : ''} ${attrs}></label>`;
    }

    function showModal(title, description, contents, wide = false, locked = false) {
        $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="backdrop"><section class="modal${wide ? ' modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><div><h2 id="modal-title">${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</div>${locked ? '' : '<button type="button" class="modal-close" aria-label="Close" data-action="close-modal">×</button>'}</div><div class="modal-body">${contents}</div></section></div>`;
        $$('.modal-form input:not([type="checkbox"]), .modal-form select, .modal-form textarea').find(element => !element.value)?.focus();
    }

    function openPasswordChange(required) {
        showModal(
            required ? 'Set your personal password' : 'Change your password',
            required ? 'This temporary account password must be changed before you can access school data.' : 'Choose a password of at least 12 characters.',
            `<form class="modal-form" data-form="change-password"><label>New password <span class="field-hint">At least 12 characters</span><span class="password-field"><input type="password" name="password" autocomplete="new-password" minlength="12" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label><label>Confirm new password<span class="password-field"><input type="password" name="confirm_password" autocomplete="new-password" minlength="12" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label><div class="modal-actions">${required ? '' : '<button type="button" class="button button-secondary" data-action="close-modal">Cancel</button>'}<button class="button button-primary" type="submit">Save new password</button></div></form>`,
            false,
            required
        );
    }

    function openBootstrapCredentials() {
        const credentials = setupCredentials || [];
        setupCredentials = null;
        const rows = credentials.map(account => `
            <div class="alert-item">
                <span class="severity-mark information"></span>
                <div class="alert-copy">
                    <strong>${esc(account.full_name)} · ${esc(roleLabels[account.role] || account.role)}</strong>
                    <small>Username: <code>${esc(account.username)}</code><br>Temporary password: <code>${esc(account.temporary_password)}</code><br>Dashboard: ${esc(account.dashboard)}</small>
                </div>
            </div>
        `).join('');
        showModal(
            'Example accounts are ready',
            'Each role has its own account and dashboard. Copy each temporary password and share it privately with the matching staff member.',
            `<div class="flash-error" style="color:#805d24;background:#fff8e7">Passwords are shown only once. Example accounts must set a new personal password before entering the system. Replace each example name and username with the correct staff details in User management.</div><div class="alert-list" style="margin-top:10px">${rows}</div><div class="modal-actions" style="margin-top:12px"><button type="button" class="button button-primary" data-action="close-bootstrap-credentials">Done — passwords saved securely</button></div>`,
            true
        );
    }

    function summaryModal(domain) {
        const data = cache.domainData;
        if (!data?.terms?.length) {
            toast('Create a reporting term before adding summary data.', true);
            return;
        }
        const hasClass = rowHasClass(domain);
        const fieldsMarkup = fields[domain].map(([name, label]) => `<label>${esc(label)}<input name="${esc(name)}" ${['best_subject', 'weakest_subject'].includes(name) ? 'type="text"' : 'type="number" min="0" step="any"'} required></label>`).join('');
        showModal(`Add ${domainLabels[domain].toLowerCase()} summary`, 'Summary values are stored for the selected reporting period and class.', `
            <form class="modal-form" data-form="summary">
                <input type="hidden" name="domain" value="${esc(domain)}">
                <div class="form-grid">
                    <label>Reporting period<select name="term_id" required>${options(data.terms.map(term => ({ value: term.id, label: termName(term) })))}</select></label>
                    ${hasClass ? `<label>Class<select name="class_id" required>${options(data.classes.map(item => ({ value: item.id, label: item.class_name })))}</select></label>` : ''}
                    ${fieldsMarkup}
                    <label class="form-full">Notes (optional)<textarea name="notes" maxlength="3000" placeholder="Add a short explanation or context"></textarea></label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save summary</button></div>
            </form>
        `, true);
    }

    async function indicatorValueModal(domainOverride = null) {
        const domain = domainOverride || $('#main-content [name="domain"]')?.value || navItems(currentUser.role).find(item => fields[item[0]])?.[0];
        const data = await api('indicators', null, `&domain=${encodeURIComponent($('#main-content [name="domain"]')?.value || domain)}`);
        const reference = cache.terms ? { terms: cache.terms, classes: cache.classes || [] } : await loadReference();
        const terms = reference.terms;
        const active = data.indicators.filter(item => Number(item.is_active));
        if (!active.length || !terms.length) {
            toast(!terms.length ? 'Create a reporting term before entering values.' : 'Add an indicator before entering values.', true);
            return;
        }
        cache.modalIndicators = active;
        showModal('Enter an indicator value', 'One value per indicator, reporting period, and class.', `
            <form class="modal-form" data-form="indicator-value">
                <div class="form-grid">
                    <label class="form-full">Indicator<select name="indicator_id" required>${options(active.map(item => ({ value: item.id, label: `${item.indicator_name} · ${item.unit} · target ${item.target_value ?? 'not set'}` })))}</select></label>
                    <label>Reporting period<select name="term_id" required>${options(terms.map(term => ({ value: term.id, label: termName(term) })))}</select></label>
                    <label>Class (optional)<select name="class_id"><option value="">School-wide</option>${options(reference.classes.map(item => ({ value: item.id, label: item.class_name })))}</select></label>
                    ${formField('value', 'Value', 'number', true, 'step="any"')}
                    <label class="form-full">Notes (optional)<textarea name="notes" maxlength="3000" placeholder="Add a short explanation or context"></textarea></label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save value</button></div>
            </form>
        `, true);
    }

    function openUserModal() {
        const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
        showModal('Add a school account', 'Assign the access role that matches each person’s school responsibilities.', `
            <form class="modal-form" data-form="user">
                <div class="form-grid">
                    ${formField('full_name', 'Full name')}
                    ${formField('username', 'Username', 'text', true, 'minlength="3" maxlength="60" pattern="[A-Za-z0-9_.\\-]+" autocomplete="off"')}
                    <label>Access role<select name="role" required>${options(roleOptions)}</select></label>
                    ${formField('linked_id', 'Linked staff ID (optional)', 'text', false)}
                    <label class="form-full">Password <span class="field-hint">Use at least 12 characters.</span><span class="password-field"><input name="password" type="password" minlength="12" autocomplete="new-password" required><button class="password-toggle" type="button" data-password-toggle aria-label="Show password" aria-pressed="false">Show</button></span></label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Create account</button></div>
            </form>
        `);
    }

    function openEditUserModal(id) {
        const user = cache.users?.find(item => Number(item.id) === Number(id));
        if (!user) throw new Error('Account not found. Reload user management and try again.');
        const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
        showModal('Edit user account', 'Replace example details with the correct staff member’s name and username.', `
            <form class="modal-form" data-form="edit-user">
                <input type="hidden" name="id" value="${Number(user.id)}">
                <div class="form-grid">
                    <label>Full name<input name="full_name" value="${esc(user.full_name)}" maxlength="160" required></label>
                    <label>Username<input name="username" value="${esc(user.username)}" minlength="3" maxlength="60" pattern="[A-Za-z0-9_.\\-]+" required></label>
                    <label>Access role<select name="role" required>${options(roleOptions, user.role)}</select></label>
                    <label>Linked staff ID (optional)<input name="linked_id" value="${esc(user.linked_id || '')}" maxlength="100"></label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save account</button></div>
            </form>
        `);
    }

    function openIndicatorModal() {
        const domains = Object.entries(domainLabels).map(([value, label]) => ({ value, label }));
        const units = ['count', '%', 'currency', 'ratio', 'score', 'days'].map(value => ({ value, label: value }));
        showModal('Add a performance indicator', 'Set a target and an optional threshold that raises a new alert.', `
            <form class="modal-form" data-form="indicator">
                <div class="form-grid">
                    <label class="form-full">Indicator name<input name="indicator_name" maxlength="140" required></label>
                    <label>Domain<select name="domain" required>${options(domains)}</select></label>
                    <label>Unit<select name="unit" required>${options(units)}</select></label>
                    ${formField('target_value', 'Target value', 'number', true, 'step="any"')}
                    <label>Alert condition<select name="alert_condition"><option value="">No threshold alert</option>${options([{ value: 'above', label: 'Above' }, { value: 'below', label: 'Below' }, { value: 'equal', label: 'Equal to' }])}</select></label>
                    ${formField('alert_threshold', 'Alert threshold', 'number', false, 'step="any"')}
                    <label>Alert severity<select name="alert_severity">${options(['information', 'warning', 'critical'].map(value => ({ value, label: titleCase(value) })))}</select></label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save indicator</button></div>
            </form>
        `);
    }

    async function openTermModal() {
        showModal('Add a reporting term', 'Set the period for school summary and indicator data.', `
            <form class="modal-form" data-form="term">
                <div class="form-grid">
                    ${formField('academic_year', 'Academic year', 'text', true, 'placeholder="2026/2027" pattern="\\d{4}(/\\d{4})?"')}
                    <label>Term<select name="term_name" required>${options(['Term 1', 'Term 2', 'Term 3'].map(value => ({ value, label: value })))}</select></label>
                    ${formField('start_date', 'Start date', 'date', false)}
                    ${formField('end_date', 'End date', 'date', false)}
                    <label class="check-row form-full"><input type="checkbox" name="is_current"> Set as the current reporting period</label>
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Add term</button></div>
            </form>
        `);
    }

    function openClassModal() {
        showModal('Add a school class', 'Set up a class in one of the supported school levels.', `
            <form class="modal-form" data-form="class">
                <div class="form-grid">
                    ${formField('class_name', 'Class name')}
                    <label>School level<select name="school_level" required>${options(['nursery', 'primary', 'secondary'].map(value => ({ value, label: titleCase(value) })))}</select></label>
                    ${formField('stream', 'Stream (optional)', 'text', false)}
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Add class</button></div>
            </form>
        `);
    }

    async function openReturnModal() {
        const terms = cache.returnTerms || cache.terms || (await api('terms')).terms;
        if (!terms.length) {
            toast('Create a reporting term before adding a statutory return.', true);
            return;
        }
        showModal('Add a statutory return', 'Track a submission required by an education authority.', `
            <form class="modal-form" data-form="return">
                <div class="form-grid">
                    ${formField('return_name', 'Return name')}
                    ${formField('authority', 'Education authority')}
                    <label>Reporting period<select name="term_id" required>${options(terms.map(term => ({ value: term.id, label: termName(term) })))}</select></label>
                    ${formField('due_date', 'Due date', 'date')}
                </div><div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Add return</button></div>
            </form>
        `);
    }

    async function generateReportModal() {
        if (!cache.reportForm) await renderReports();
        if (!cache.reportDefinitions?.length) {
            toast('There are no reports available for your role.', true);
            return;
        }
        if (!cache.terms?.length) {
            toast('Create a reporting term before generating a report.', true);
            return;
        }
        showModal('Generate a school report', 'Choose a report, term, and output format.', cache.reportForm, true);
    }

    async function downloadReport(data) {
        const response = await fetch('api.php?action=generate_report', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'text/csv', 'X-CSRF-Token': csrf },
            body: JSON.stringify(data)
        });
        if (!response.ok) {
            let message = 'The report could not be generated.';
            try { message = (await response.json()).error || message; } catch { /* The server returned a non-JSON error response. */ }
            throw new Error(message);
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'school-report.csv';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        $('#modal-root').innerHTML = '';
        toast('Your spreadsheet-ready CSV report has been downloaded.');
        await navigate('reports');
    }

    function reportResult(result) {
        const rows = result.rows || [];
        const headers = rows.length ? Object.keys(rows[0]).map(key => ({ key, label: titleCase(key) })) : [];
        return `<div class="report-result"><h3>${esc(result.report)} · ${esc(termName(result.term))}</h3>${rows.length ? table(headers, rows) : empty('There are no summary figures for this reporting period yet.')}</div>`;
    }

    async function handleForm(form) {
        const kind = form.dataset.form;
        const data = Object.fromEntries(new FormData(form).entries());
        if (kind === 'user') {
            await api('create_user', data);
            toast('Account created successfully.');
            $('#modal-root').innerHTML = '';
            return navigate('users');
        }
        if (kind === 'edit-user') {
            await api('update_user', data);
            toast('Account profile updated.');
            $('#modal-root').innerHTML = '';
            return navigate('users');
        }
        if (kind === 'change-password') {
            if (data.password !== data.confirm_password) {
                throw new Error('The new password and confirmation do not match.');
            }
            const result = await api('change_password', { password: data.password });
            currentUser.must_change_password = false;
            startPendingRegistrationPolling();
            $('#modal-root').innerHTML = '';
            toast(result.message);
            await navigate('dashboard');
            if (setupCredentials?.length) openBootstrapCredentials();
            return;
        }
        if (kind === 'summary') {
            const result = await api('save_summary', data);
            toast(result.message);
            $('#modal-root').innerHTML = '';
            return navigate(data.domain);
        }
        if (kind === 'indicator') {
            await api('save_indicator', data);
            toast('Performance indicator added.');
            $('#modal-root').innerHTML = '';
            return navigate('indicators');
        }
        if (kind === 'indicator-value') {
            await api('save_value', data);
            toast('Indicator value saved. Any matching alert has been raised.');
            $('#modal-root').innerHTML = '';
            return navigate('values');
        }
        if (kind === 'term') {
            data.is_current = form.elements.is_current.checked;
            await api('save_term', data);
            toast('Reporting term added.');
            $('#modal-root').innerHTML = '';
            return navigate('terms');
        }
        if (kind === 'class') {
            await api('save_class', data);
            toast('School class added.');
            $('#modal-root').innerHTML = '';
            return navigate('terms');
        }
        if (kind === 'return') {
            await api('create_return', data);
            toast('Statutory return added.');
            $('#modal-root').innerHTML = '';
            return navigate('returns');
        }
        if (kind === 'report') {
            if (data.format === 'csv') return downloadReport(data);
            const result = await api('generate_report', data);
            const modal = $('.modal');
            $('.modal-body', modal).innerHTML = reportResult(result) +
                `<div class="modal-actions" style="margin-top:12px"><button class="button button-secondary" type="button" data-action="close-modal">Close</button></div>`;
            return navigate('reports');
        }
    }

    document.addEventListener('click', async event => {
        const target = event.target.closest('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        try {
            if (action === 'close-modal' || action === 'backdrop' && event.target === target) {
                if (currentUser?.must_change_password) return;
                $('#modal-root').innerHTML = '';
                return;
            }
            if (action === 'close-bootstrap-credentials') {
                $('#modal-root').innerHTML = '';
                return;
            }
            if (action === 'summary') return summaryModal(currentPage);
            if (action === 'indicator') return openIndicatorModal();
            if (action === 'indicator-value') return await indicatorValueModal();
            if (action === 'inventory-value') return await indicatorValueModal('inventory');
            if (action === 'user') return openUserModal();
            if (action === 'edit-user') return openEditUserModal(target.dataset.id);
            if (action === 'reset-user-password') {
                const result = await api('reset_user_password', { id: target.dataset.id });
                showModal(
                    'Temporary password created',
                    'Share this one-time password privately. The user must change it at their next sign-in.',
                    `<div class="alert-item"><div class="alert-copy"><strong>${esc(result.credential.full_name)} · ${esc(roleLabels[result.credential.role] || result.credential.role)}</strong><small>Username: <code>${esc(result.credential.username)}</code><br>Temporary password: <code>${esc(result.credential.temporary_password)}</code></small></div></div><div class="modal-actions" style="margin-top:15px"><button class="button button-primary" type="button" data-action="close-modal">Done — password saved securely</button></div>`
                );
                return;
            }
            if (action === 'term') return await openTermModal();
            if (action === 'class') return openClassModal();
            if (action === 'return') return await openReturnModal();
            if (action === 'generate-report') return await generateReportModal();
            if (action === 'toggle-user') {
                const approving = target.textContent.trim() === 'Approve & activate';
                const prompt = approving ? 'Approve this user’s selected role and activate their account?' : 'Deactivate this account?';
                if (!window.confirm(prompt)) return;
                await api('toggle_user', { id: target.dataset.id });
                toast('Account access updated.');
                return navigate('users');
            }
            if (action === 'ack-alert') {
                await api('acknowledge_alert', { id: target.dataset.id });
                toast('Alert acknowledged and recorded.');
                return navigate('alerts');
            }
            if (action === 'return-status') {
                await api('update_return', { id: target.dataset.id, status: target.dataset.status });
                toast(`Return marked ${target.dataset.status}.`);
                return navigate('returns');
            }
            if (action === 'sync-source') {
                const source = cache.sources?.find(item => Number(item.id) === Number(target.dataset.id));
                if (!source) throw new Error('Data source not found.');
                showModal('Record data-source status', `${source.source_name} · ${domainLabels[source.domain]}. This records status only; it does not import records from an external system.`, `
                    <form class="modal-form" data-form="sync">
                        <input type="hidden" name="id" value="${Number(source.id)}">
                        <label>Latest sync status<select name="status">${options(['healthy', 'delayed', 'failed'].map(value => ({ value, label: titleCase(value) })), source.sync_status)}</select></label>
                        <label>Error details (optional)<textarea name="last_error" maxlength="3000" placeholder="Add a reason for delayed or failed imports"></textarea></label>
                        <div class="modal-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Record status</button></div>
                    </form>
                `);
                return;
            }
        } catch (error) {
            toast(error.message, true);
        }
    });

    document.addEventListener('submit', async event => {
        const form = event.target;
        if (form.id === 'login-form') {
            event.preventDefault();
            const button = $('button[type="submit"]', form);
            button.disabled = true;
            $('#login-error').hidden = true;
            try {
                const data = Object.fromEntries(new FormData(form).entries());
                const result = await api('login', data);
                csrf = result.csrf || csrf;
                showApp(result.user, result.setup_credentials);
            } catch (error) {
                $('#login-error').textContent = error.message;
                $('#login-error').hidden = false;
            } finally {
                button.disabled = false;
            }
            return;
        }
        if (form instanceof HTMLFormElement && form.dataset.form) {
            event.preventDefault();
            const button = $('button[type="submit"]', form);
            button.disabled = true;
            try {
                if (form.dataset.form === 'sync') {
                    const data = Object.fromEntries(new FormData(form).entries());
                    const result = await api('record_sync', data);
                    $('#modal-root').innerHTML = '';
                    toast(result.message);
                    return await navigate('sources');
                }
                await handleForm(form);
            } catch (error) {
                toast(error.message, true);
            } finally {
                button.disabled = false;
            }
        }
    });

    $('#logout-button').addEventListener('click', async () => {
        try {
            await api('logout', {});
        } catch (error) {
            toast(error.message, true);
        } finally {
            currentUser = null;
            window.location.assign('index.php');
        }
    });
    $('#main-content').addEventListener('change', event => {
        if (event.target.matches('[name="domain"]') && currentPage === 'values') renderPage('values');
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !currentUser?.must_change_password) $('#modal-root').innerHTML = '';
    });

    (async function initialize() {
        try {
            const result = await api('session');
            csrf = result.csrf;
            if (result.user) showApp(result.user, result.setup_credentials);
            else showLogin();
        } catch {
            showLogin('The system could not connect to the database. Ask the administrator to check the SMIRS setup.');
        }
    })();
})();
