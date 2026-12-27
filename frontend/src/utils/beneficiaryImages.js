export const BENEFICIARY_IMAGES = {
  Farmers: {
    src: '/images/farmers.jpg',
    altEn: 'Smiling Indian farmers in a green agricultural field',
    altHi: 'हरे-भरे खेत में मुस्कुराते भारतीय किसान',
  },
  Students: {
    src: '/images/students.jpg',
    altEn: 'Smiling Indian students holding books on campus',
    altHi: 'परिसर में किताबें लिए मुस्कुराते भारतीय छात्र',
  },
  Women: {
    src: '/images/women.jpg',
    altEn: 'Smiling Indian woman entrepreneur in her workshop',
    altHi: 'अपने कार्यस्थल में मुस्कुराती भारतीय महिला उद्यमी',
  },
  PwD: {
    src: '/images/pwd.jpg',
    altEn: 'Smiling Indian professional using a wheelchair in an accessible workspace',
    altHi: 'सुलभ कार्यस्थल में व्हीलचेयर पर मुस्कुराती भारतीय पेशेवर',
  },
};

export function getBeneficiaryImage(category) {
  return BENEFICIARY_IMAGES[category] || null;
}
