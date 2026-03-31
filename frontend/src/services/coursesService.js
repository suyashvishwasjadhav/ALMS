import api from './api';

export const coursesService = {
  listCourses: (params = {}) =>
    api.get('/courses/', { params }),

  createCourse: (payload) =>
    api.post('/courses/', payload),

  getCourse: (id) =>
    api.get(`/courses/${id}/`),

  updateCourse: (id, payload) =>
    api.patch(`/courses/${id}/`, payload),

  deleteCourse: (id) =>
    api.delete(`/courses/${id}/`),

  getMyCourses: () =>
    api.get('/courses/my-courses/'),

  getAvailableMembers: () =>
    api.get('/courses/available-members/'),
};
