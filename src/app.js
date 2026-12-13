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

document.querySelector('#booking-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const message = [
    'Olá! Gostaria de solicitar uma avaliação na Spenciere Estética Automotiva.',
    '', `Nome: ${data.get('name')}`, `WhatsApp: ${data.get('phone')}`,
    `Veículo: ${data.get('vehicle')}`, `Serviço: ${data.get('service')}`,
    data.get('message') ? `Detalhes: ${data.get('message')}` : ''
  ].filter(Boolean).join('\n');
  document.querySelector('#form-note').textContent = 'Abrindo o WhatsApp com sua solicitação pronta. Escolha a conversa da Spenciere e toque em enviar.';
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
});

const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
}), { threshold: .12 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
document.querySelector('#year').textContent = new Date().getFullYear();
