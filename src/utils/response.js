export const success = (res, data = {}, message = 'Success', statusCode = 200) => {
  return res.status(statusCode).json({
    status: 'success',
    message,
    data,
  });
};

export const error = (res, message = 'Something went wrong', statusCode = 500, errors = null) => {
  const response = { status: 'error', message };
  if (errors) response.errors = errors;
  return res.status(statusCode).json(response);
};

export const paginated = (res, data, total, page, limit) => {
  return res.status(200).json({
    status: 'success',
    data,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(total / limit),
    },
  });
};