'use strict';

const IST_TIMEZONE = 'Asia/Kolkata';

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

function formatDateTimeIST(isoOrDate) {
  const dateObj = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dateObj.getTime())) {
    return { date: '', time: '' };
  }
  return {
    date: dateFormatter.format(dateObj),
    time: timeFormatter.format(dateObj).toUpperCase(),
  };
}

module.exports = {
  IST_TIMEZONE,
  formatDateTimeIST,
};
