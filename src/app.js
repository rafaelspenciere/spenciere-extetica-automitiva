const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
menuButton.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
});
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open'); menuButton.setAttribute('aria-expanded', 'false');
}));

document.querySelectorAll('[data-service]').forEach(link => link.addEventListener('click', () => {
  document.querySelector('[name="service"]').value = link.dataset.service;
}));

const phone = document.querySelector('[name="phone"]');
phone.addEventListener('input', () => {
  const digits = phone.value.replace(/\D/g, '').slice(0, 11);
  phone.value = digits.length > 10
    ? digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
    : digits.length > 6 ? digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : digits.length > 2 ? digits.replace(/(\d{2})(\d{0,5})/, '($1) $2') : digits;
});

const SUPABASE_URL = 'https://mkbwtixymruyzkbguswe.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rYnd0aXh5bXJ1eXprYmd1c3dlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxNjMzOTgsImV4cCI6MjExMjczOTM5OH0.r3dB6Go7bzYaVwMO1xkLcYg9zu8TYG4aY_2QSPmcXuk';

document.querySelector('#booking-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const submit = form.querySelector('button[type="submit"]');
  const followup = document.querySelector('#whatsapp-followup');
  const message = [
    'Olá! Gostaria de solicitar uma avaliação na Spenciere Estética Automotiva.',
    '', `Nome: ${data.get('name')}`, `WhatsApp: ${data.get('phone')}`,
    `Veículo: ${data.get('vehicle')}`, `Serviço: ${data.get('service')}`,
    data.get('message') ? `Detalhes: ${data.get('message')}` : ''
  ].filter(Boolean).join('\n');
  submit.disabled = true;
  submit.innerHTML = 'Registrando solicitação…';
  const note = document.querySelector('#form-note');
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/lead-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ name: data.get('name'), phone: data.get('phone'), vehicle: data.get('vehicle'), service: data.get('service'), message: data.get('message'), company_website: data.get('company_website') })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível registrar sua solicitação.');
    submit.hidden = true;
    followup.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    followup.hidden = false;
    note.textContent = result.emailSent
      ? 'Solicitação registrada e nossa equipe foi avisada por e-mail. Se preferir, continue pelo WhatsApp.'
      : 'Solicitação registrada. Para avisar a equipe agora, continue pelo WhatsApp, escolha a conversa da Spenciere e toque em enviar.';
  } catch (error) {
    submit.disabled = false;
    submit.innerHTML = 'Tentar novamente <span>↗</span>';
    note.textContent = error.message || 'Falha de conexão. Tente novamente em instantes.';
  }
});

const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
}), { threshold: .12 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
document.querySelector('#year').textContent = new Date().getFullYear();
